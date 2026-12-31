import { prisma } from '../../config/database.js'
import { Prisma } from '../../generated/prisma/client.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { logAudit } from '../audit/audit.service.js'
import { createExpense } from '../expenses/expense.service.js'
import {
  generateInvoicePdfBuffer,
  generateCustomerReportPdfBuffer,
  generateGstReportPdfBuffer,
  resolveOrderNotice,
} from './invoice.pdf.js'
export { resolveOrderNotice }
import nodemailer from 'nodemailer'
import type {
  CreateInvoiceInput,
  UpdateInvoiceInput,
  ListInvoicesInput,
  ListInvoicePaymentsInput,
  RecordPaymentInput,
  UpdateInvoiceSettingsInput,
  SendInvoiceEmailInput,
  SendInvoiceWhatsAppInput,
} from './invoice.validation.js'

export class InvoiceServiceError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'InvoiceServiceError'
  }
}

export interface InvoiceCurrency {
  code: string
  symbol: string
  name: string
  locale: string
  enabled?: boolean
}

export const SUPPORTED_INVOICE_CURRENCIES: InvoiceCurrency[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', locale: 'en-AE' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'AUD', symbol: 'AU$', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'SGD', symbol: 'SG$', name: 'Singapore Dollar', locale: 'en-SG' },
]

const SUPPORTED_CURRENCY_CODES = new Set(SUPPORTED_INVOICE_CURRENCIES.map((c) => c.code))

function resolveEnabledCurrencyCodes(rawCodes?: string[] | null): string[] {
  if (!Array.isArray(rawCodes) || rawCodes.length === 0) {
    return SUPPORTED_INVOICE_CURRENCIES.map((c) => c.code)
  }
  const normalized = new Set(rawCodes.map((c) => String(c).trim().toUpperCase()))
  const valid = SUPPORTED_INVOICE_CURRENCIES.filter((c) => normalized.has(c.code)).map((c) => c.code)
  return valid.length > 0 ? valid : SUPPORTED_INVOICE_CURRENCIES.map((c) => c.code)
}

function resolveDefaultCurrency(enabledCodes: string[]): string {
  return enabledCodes.includes('INR') ? 'INR' : enabledCodes[0] || 'INR'
}

type CompanyInvoiceStatus = 'DRAFT' | 'ISSUED' | 'SENT' | 'CANCELLED'
type InvoicePaymentStatusValue = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE'

function getUtcTodayDate(): Date {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0))
}

function normalizeCompanyInvoiceStatus(
  rawStatus?: string | null,
  fallback: CompanyInvoiceStatus = 'DRAFT',
  hasBeenSent = false
): CompanyInvoiceStatus {
  const s = (rawStatus || '').trim().toUpperCase()
  if (s === 'DRAFT' || s === 'ISSUED' || s === 'SENT' || s === 'CANCELLED') {
    return s
  }
  if (s === 'PAID' || s === 'PARTIALLY_PAID' || s === 'OVERDUE' || s === 'PENDING') {
    return hasBeenSent ? 'SENT' : 'ISSUED'
  }
  return fallback
}

function resolveInvoicePaymentStatus(params: {
  amountPaid: number
  amountDue: number
  dueDate: Date
  companyStatus: string
  requestedPaymentStatus?: string | null
  existingPaymentStatus?: string | null
}): InvoicePaymentStatusValue {
  const { amountPaid, amountDue, dueDate, companyStatus, requestedPaymentStatus, existingPaymentStatus } = params
  if (amountDue <= 0 && amountPaid > 0) return 'PAID'
  if (amountPaid > 0 && amountDue > 0) return 'PARTIALLY_PAID'

  const requested = (requestedPaymentStatus || '').trim().toUpperCase()
  if (requested === 'PAID' || requested === 'PARTIALLY_PAID' || requested === 'OVERDUE' || requested === 'UNPAID') {
    return requested
  }

  const existing = (existingPaymentStatus || '').trim().toUpperCase()
  if (existing === 'PAID' || existing === 'PARTIALLY_PAID') {
    return existing
  }

  const today = getUtcTodayDate()
  const dueDay = new Date(Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate(), 0, 0, 0, 0))
  if (amountDue > 0 && dueDay < today && companyStatus !== 'DRAFT' && companyStatus !== 'CANCELLED') {
    return 'OVERDUE'
  }
  return 'UNPAID'
}

function formatInvoiceCurrency(amount: number, currencyCode?: string | null): string {
  const code = (currencyCode || 'INR').toUpperCase()
  const match = SUPPORTED_INVOICE_CURRENCIES.find((c) => c.code === code)
  const locale = match?.locale || 'en-IN'
  const num = Number(amount || 0)
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num)
  } catch {
    const symbol = match?.symbol || code
    return `${symbol} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
}

export async function getSupportedCurrencies(options?: { includeDisabled?: boolean }) {
  const settings = await getInvoiceSettings()
  const enabledCodes = resolveEnabledCurrencyCodes(settings.enabledCurrencies)
  const enabledSet = new Set(enabledCodes)

  const allCurrencies = SUPPORTED_INVOICE_CURRENCIES.map((currency) => ({
    ...currency,
    enabled: enabledSet.has(currency.code),
  }))

  const currencies = options?.includeDisabled
    ? allCurrencies
    : allCurrencies.filter((currency) => currency.enabled)

  return {
    currencies,
    defaultCurrency: resolveDefaultCurrency(enabledCodes),
  }
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, lastDay))
  return d
}

function resolveRecurrence(input: {
  billingType?: 'ONE_TIME' | 'MONTHLY'
  recurrenceEnabled?: boolean
  generateDaysBefore?: number | null
  recurrenceEndDate?: Date | null
  issueDate: Date
  dueDate: Date
}) {
  const billingType = input.billingType || 'ONE_TIME'
  const recurrenceEnabled = billingType === 'MONTHLY' ? (input.recurrenceEnabled ?? true) : false
  const generateDaysBefore =
    recurrenceEnabled ? Math.max(0, Math.min(60, Number(input.generateDaysBefore ?? 5))) : null

  let nextGenerateAt: Date | null = null
  if (recurrenceEnabled) {
    const nextDueDate = addMonths(new Date(input.dueDate), 1)
    nextGenerateAt = new Date(nextDueDate)
    nextGenerateAt.setDate(nextGenerateAt.getDate() - (generateDaysBefore ?? 0))
    nextGenerateAt.setHours(9, 0, 0, 0)
  }

  return {
    billingType,
    recurrenceEnabled,
    generateDaysBefore,
    recurrenceEndDate: input.recurrenceEndDate ?? null,
    nextGenerateAt,
  }
}
export function cleanAddress(raw?: string | null): string {
  if (!raw) return ''
  const segments = raw
    .split(',')
    .map((s) => s.trim().replace(/^[,\s]+|[.,\s]+$/g, ''))
    .filter(Boolean)
  const uniqueSegments: string[] = []
  for (const seg of segments) {
    const norm = seg.toLowerCase().replace(/[.,\s]/g, '')
    const alreadyExists = uniqueSegments.some(
      (u) => u.toLowerCase().replace(/[.,\s]/g, '') === norm
    )
    if (!alreadyExists) {
      uniqueSegments.push(seg)
    }
  }
  return uniqueSegments.join(', ')
}

export function formatBillingAddress(company?: {
  address?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
} | null): string | null {
  if (!company) return null
  const cleanedAddr = cleanAddress(company.address)
  const city = (company.city || '').trim().replace(/^[,\s]+|[.,\s]+$/g, '')
  const state = (company.state || '').trim().replace(/^[,\s]+|[.,\s]+$/g, '')
  const country = (company.country || '').trim().replace(/^[,\s]+|[.,\s]+$/g, '')

  if (!cleanedAddr) {
    return cleanAddress([city, state, country].filter(Boolean).join(', ')) || null
  }

  const lower = cleanedAddr.toLowerCase()
  const extraParts: string[] = []

  if (city && !lower.includes(city.toLowerCase())) {
    extraParts.push(city)
  }
  if (state && !lower.includes(state.toLowerCase())) {
    extraParts.push(state)
  }
  if (country && !lower.includes(country.toLowerCase())) {
    extraParts.push(country)
  }

  return cleanAddress([cleanedAddr, ...extraParts].join(', ')) || null
}

/**
 * Automatically seeds permission codes for invoice module
 */
export async function ensureInvoicePermissions(): Promise<void> {
  try {
    const permissions = [
      ['invoices.view', 'View invoices and payment receipts'],
      ['invoices.create', 'Create and generate new invoices'],
      ['invoices.edit', 'Edit invoices and record payments'],
      ['invoices.delete', 'Delete invoices'],
      ['invoices.settings', 'Manage invoice editions, branding and numbering settings'],
    ]

    for (const [code, description] of permissions) {
      await prisma.permission.upsert({
        where: { code },
        update: { description },
        create: { code, description },
      })
    }

    const adminRole = await prisma.role.findFirst({
      where: { name: 'ADMIN' },
      select: { id: true },
    })

    const salesManagerRole = await prisma.role.findFirst({
      where: { name: 'SALES_MANAGER' },
      select: { id: true },
    })

    const salesEmployeeRole = await prisma.role.findFirst({
      where: { name: 'SALES_EMPLOYEE' },
      select: { id: true },
    })

    const reportViewerRole = await prisma.role.findFirst({
      where: { name: 'REPORT_VIEWER' },
      select: { id: true },
    })

    const dbPermissions = await prisma.permission.findMany({
      where: { code: { startsWith: 'invoices.' } },
      select: { id: true, code: true },
    })

    if (adminRole) {
      await prisma.rolePermission.createMany({
        data: dbPermissions.map((p) => ({
          roleId: adminRole.id,
          permissionId: p.id,
        })),
        skipDuplicates: true,
      })
    }

    if (salesManagerRole) {
      const nonSettingsPermissions = dbPermissions.filter((p) => p.code !== 'invoices.settings')
      await prisma.rolePermission.createMany({
        data: nonSettingsPermissions.map((p) => ({
          roleId: salesManagerRole.id,
          permissionId: p.id,
        })),
        skipDuplicates: true,
      })

      const settingsPerm = dbPermissions.find((p) => p.code === 'invoices.settings')
      if (settingsPerm) {
        await prisma.rolePermission.deleteMany({
          where: {
            roleId: salesManagerRole.id,
            permissionId: settingsPerm.id,
          },
        })
      }
    }

    if (salesEmployeeRole) {
      const employeePerms = dbPermissions.filter((p) =>
        ['invoices.view', 'invoices.create', 'invoices.edit'].includes(p.code)
      )
      await prisma.rolePermission.createMany({
        data: employeePerms.map((p) => ({
          roleId: salesEmployeeRole.id,
          permissionId: p.id,
        })),
        skipDuplicates: true,
      })
    }

    if (reportViewerRole) {
      const viewPerm = dbPermissions.find((p) => p.code === 'invoices.view')
      if (viewPerm) {
        await prisma.rolePermission.createMany({
          data: [{ roleId: reportViewerRole.id, permissionId: viewPerm.id }],
          skipDuplicates: true,
        })
      }
    }
  } catch (err) {
    console.error('[InvoiceService] Failed to ensure invoice permissions:', err)
  }
}

/**
 * Retrieves global invoice and company branding settings
 */
export async function getInvoiceSettings() {
  let settings = await prisma.invoiceSetting.findFirst({
    orderBy: { id: 'asc' },
  })

  if (!settings) {
    settings = await prisma.invoiceSetting.create({
      data: {
        companyName: 'Vibrantick Infotech Solutions',
        companyEmail: 'info@vibrantick.in',
        companyPhone: '+91 8699792040',
        whatsappNumber: '8699792040',
        addressLine1: 'SCO 12, Level 2, IT Park',
        city: 'Mohali',
        state: 'Punjab',
        country: 'India',
        pincode: '160071',
        gstin: '03ABCDE1234F1Z5',
        panNumber: 'ABCDE1234F',

        bankName: 'HDFC Bank',
        bankAccountNo: '50200012345678',
        bankIfsc: 'HDFC0001234',
        bankBranch: 'IT Park Branch',
        upiId: '8699792040@upi',

        invoicePrefix: 'VIS',
        nextNumber: 1001,
        defaultTemplate: 'VIBRANT_TECH',
        brandColor: '#1d61e7',
        defaultNotes: 'Thank you for partnering with Vibrantick Infotech Solutions.',
        defaultTerms:
          '1. Payment is due within 15 days of invoice date.\n2. Please quote the invoice number when making electronic transfer.\n3. All disputes are subject to local jurisdiction.',
        enabledCurrencies: SUPPORTED_INVOICE_CURRENCIES.map((c) => c.code),

        autoInvoiceOnDealWon: true,
        autoSyncCashflow: true,
      },
    })
  }

  return settings
}

/**
 * Updates invoice settings
 */
export async function updateInvoiceSettings(input: UpdateInvoiceSettingsInput, userId?: number) {
  const current = await getInvoiceSettings()

  let normalizedEnabledCurrencies: string[] | undefined
  if (input.enabledCurrencies !== undefined) {
    const requested = input.enabledCurrencies.map((c) => c.trim().toUpperCase()).filter(Boolean)
    const invalidCodes = requested.filter((c) => !SUPPORTED_CURRENCY_CODES.has(c))
    if (invalidCodes.length > 0) {
      throw new InvoiceServiceError(`Unsupported currency code(s): ${invalidCodes.join(', ')}`, 400)
    }
    const requestedSet = new Set(requested)
    normalizedEnabledCurrencies = SUPPORTED_INVOICE_CURRENCIES
      .filter((c) => requestedSet.has(c.code))
      .map((c) => c.code)
    if (normalizedEnabledCurrencies.length === 0) {
      throw new InvoiceServiceError('At least one currency must be enabled', 400)
    }
  }

  const updated = await prisma.invoiceSetting.update({
    where: { id: current.id },
    data: {
      ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
      ...(input.companyLogo !== undefined ? { companyLogo: input.companyLogo } : {}),
      ...(input.companyEmail !== undefined ? { companyEmail: input.companyEmail } : {}),
      ...(input.companyPhone !== undefined ? { companyPhone: input.companyPhone } : {}),
      ...(input.whatsappNumber !== undefined ? { whatsappNumber: input.whatsappNumber } : {}),
      ...(input.addressLine1 !== undefined ? { addressLine1: input.addressLine1 } : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
      ...(input.state !== undefined ? { state: input.state } : {}),
      ...(input.country !== undefined ? { country: input.country } : {}),
      ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
      ...(input.gstin !== undefined ? { gstin: input.gstin } : {}),
      ...(input.panNumber !== undefined ? { panNumber: input.panNumber } : {}),
      ...(input.bankName !== undefined ? { bankName: input.bankName } : {}),
      ...(input.bankAccountNo !== undefined ? { bankAccountNo: input.bankAccountNo } : {}),
      ...(input.bankIfsc !== undefined ? { bankIfsc: input.bankIfsc } : {}),
      ...(input.bankBranch !== undefined ? { bankBranch: input.bankBranch } : {}),
      ...(input.upiId !== undefined ? { upiId: input.upiId } : {}),
      ...(input.invoicePrefix !== undefined ? { invoicePrefix: input.invoicePrefix } : {}),
      ...(input.nextNumber !== undefined ? { nextNumber: input.nextNumber } : {}),
      ...(input.defaultTemplate !== undefined ? { defaultTemplate: input.defaultTemplate } : {}),
      ...(input.brandColor !== undefined ? { brandColor: input.brandColor } : {}),
      ...(input.defaultNotes !== undefined ? { defaultNotes: input.defaultNotes } : {}),
      ...(input.defaultTerms !== undefined ? { defaultTerms: input.defaultTerms } : {}),
      ...(normalizedEnabledCurrencies !== undefined ? { enabledCurrencies: normalizedEnabledCurrencies } : {}),
      ...(input.autoInvoiceOnDealWon !== undefined ? { autoInvoiceOnDealWon: input.autoInvoiceOnDealWon } : {}),
      ...(input.autoSyncCashflow !== undefined ? { autoSyncCashflow: input.autoSyncCashflow } : {}),
    },
  })

  if (userId) {
    void logAudit({
      actorId: userId,
      action: 'UPDATE',
      entityType: 'InvoiceSetting',
      entityId: updated.id,
      before: current,
      after: updated,
    })
  }

  return updated
}

/**
 * Calculates item totals, taxes, and grand totals
 */
export function calculateTotals(
  items: Array<{
    itemName: string
    hsnCode?: string | null
    description?: string | null
    quantity: number
    unitPrice: number
    discountPercent?: number
    taxPercent?: number
    productServiceId?: number | null
  }>,
  taxType: 'INTRA_STATE' | 'INTER_STATE' | 'EXEMPT',
  totalDiscount = 0
) {
  let subtotal = 0
  let totalTax = 0

  const processedItems = items.map((item) => {
    const qty = Number(item.quantity) || 1
    const price = Number(item.unitPrice) || 0
    const discPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0))
    const taxRate = taxType === 'EXEMPT' ? 0 : Math.min(100, Math.max(0, Number(item.taxPercent) || 0))

    const rawTotal = qty * price
    const itemDiscount = rawTotal * (discPct / 100)
    const taxableAmount = Math.max(0, rawTotal - itemDiscount)
    const itemTaxAmount = taxableAmount * (taxRate / 100)
    const lineTotal = taxableAmount + itemTaxAmount

    subtotal += taxableAmount
    totalTax += itemTaxAmount

    return {
      productServiceId: item.productServiceId || null,
      itemName: item.itemName,
      hsnCode: item.hsnCode?.trim() || null,
      description: item.description || null,
      quantity: new Prisma.Decimal(qty),
      unitPrice: new Prisma.Decimal(price),
      discountPercent: new Prisma.Decimal(discPct),
      taxPercent: new Prisma.Decimal(taxRate),
      lineTotal: new Prisma.Decimal(Number(lineTotal.toFixed(2))),
    }
  })

  subtotal = Number(subtotal.toFixed(2))
  totalTax = Number(totalTax.toFixed(2))
  const grandTotal = Math.max(0, Number((subtotal + totalTax - totalDiscount).toFixed(2)))

  return {
    subtotal: new Prisma.Decimal(subtotal),
    taxAmount: new Prisma.Decimal(totalTax),
    totalDiscount: new Prisma.Decimal(totalDiscount),
    grandTotal: new Prisma.Decimal(grandTotal),
    processedItems,
  }
}

/**
 * Calculates current working financial year (e.g., April 2026 to March 2027 -> '2026-27')
 */
export function getFinancialYear(d: Date = new Date()): string {
  const year = d.getFullYear()
  const month = d.getMonth() // 0-indexed: 0 is Jan, 3 is April
  const startYear = month >= 3 ? year : year - 1
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0')
  return `${startYear}-${endYearShort}`
}

/**
 * Formats invoice number as PREFIX/YYYY-YY/NNN (e.g., VIS/2026-27/040)
 */
export function formatInvoiceNumber(
  rawPrefix?: string | null,
  sequence: number = 1,
  date: Date = new Date()
): string {
  let cleanPrefix = (rawPrefix || 'VIS').trim()
  // Normalize legacy prefixes like 'VIS-INV-' or 'VIS-' to 'VIS'
  if (/^VIS(?:-INV)?[-/]*$/i.test(cleanPrefix)) {
    cleanPrefix = 'VIS'
  }
  // Strip trailing slashes or hyphens
  cleanPrefix = cleanPrefix.replace(/[\/-]+$/, '').trim()
  // Strip any year or financial year pattern accidentally typed into prefix
  cleanPrefix = cleanPrefix.replace(/\/\d{4}(?:-\d{2,4})?$/i, '').trim()
  if (!cleanPrefix) cleanPrefix = 'VIS'

  const fy = getFinancialYear(date)
  const sequenceStr = sequence.toString().padStart(3, '0')
  return `${cleanPrefix}/${fy}/${sequenceStr}`
}

/**
 * Previews the next sequence invoice number without incrementing the counter
 */
export async function previewNextInvoiceNumber(): Promise<string> {
  const settings = await getInvoiceSettings()
  return formatInvoiceNumber(settings.invoicePrefix, settings.nextNumber)
}

/**
 * Generates sequential invoice number atomically
 */
export async function getNextInvoiceNumber(): Promise<string> {
  const settings = await getInvoiceSettings()

  // Atomically increment sequence counter
  const updated = await prisma.invoiceSetting.update({
    where: { id: settings.id },
    data: { nextNumber: { increment: 1 } },
    select: { nextNumber: true, invoicePrefix: true },
  })

  // The allocated number for this invoice is the pre-increment value
  const allocatedNumber = updated.nextNumber - 1
  return formatInvoiceNumber(updated.invoicePrefix, allocatedNumber)
}

/**
 * Creates a new invoice manually
 */
export async function createInvoice(input: CreateInvoiceInput, userId: number) {
  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, deletedAt: null },
    include: { company: true, primaryContact: true },
  })
  if (!customer) {
    throw new InvoiceServiceError('Customer not found or has been deleted', 404)
  }

  // Update customer's company address if a custom billing address was provided
  if (input.billingAddress && customer.companyId) {
    await prisma.company.update({
      where: { id: customer.companyId },
      data: { address: cleanAddress(input.billingAddress) },
    }).catch(() => null)
  }

  if (input.dealId) {
    const deal = await prisma.deal.findFirst({
      where: { id: input.dealId, deletedAt: null },
    })
    if (!deal) {
      throw new InvoiceServiceError('Selected deal not found', 404)
    }
  }

  const settings = await getInvoiceSettings()
  let invoiceNumber = input.invoiceNumber?.trim()
  if (!invoiceNumber) {
    invoiceNumber = await getNextInvoiceNumber()
  } else {
    // If the provided invoice number ends with digits >= settings.nextNumber, advance nextNumber
    const match = invoiceNumber.match(/(\d+)$/)
    if (match) {
      const num = parseInt(match[1], 10)
      if (num >= settings.nextNumber) {
        await prisma.invoiceSetting.update({
          where: { id: settings.id },
          data: { nextNumber: num + 1 },
        })
      }
    }
  }

  // Check duplicate invoice number
  const existing = await prisma.invoice.findUnique({
    where: { invoiceNumber },
  })
  if (existing) {
    // If the conflicting invoice number was the previewed sequential number, atomically generate the next available sequence number
    const fy = getFinancialYear()
    const cleanP = (settings.invoicePrefix || 'VIS').replace(/[\/-]+$/, '')
    const isSequentialPattern =
      invoiceNumber.startsWith(`${cleanP}/${fy}/`) ||
      invoiceNumber.startsWith(settings.invoicePrefix)
    if (isSequentialPattern) {
      invoiceNumber = await getNextInvoiceNumber()
    } else {
      throw new InvoiceServiceError(`Invoice number "${invoiceNumber}" already exists`, 409)
    }
  }

  // Validate and sanitize any productServiceIds in items
  const productIds = input.items
    .map((i) => i.productServiceId)
    .filter((id): id is number => typeof id === 'number' && id > 0)
  if (productIds.length > 0) {
    const existingProducts = await prisma.productService.findMany({
      where: { id: { in: productIds } },
      select: { id: true, hsnCode: true },
    })
    const productMap = new Map(existingProducts.map((p) => [p.id, p]))
    for (const item of input.items) {
      if (item.productServiceId) {
        const prod = productMap.get(item.productServiceId)
        if (!prod) {
          item.productServiceId = null
        } else if (!item.hsnCode && prod.hsnCode) {
          item.hsnCode = prod.hsnCode
        }
      }
    }
  }

  const { subtotal, taxAmount, totalDiscount, grandTotal, processedItems } = calculateTotals(
    input.items,
    input.taxType,
    input.totalDiscount
  )

  const companyStatus = normalizeCompanyInvoiceStatus(input.status, 'DRAFT')
  const requestedPaid = input.paymentStatus === 'PAID' || input.status === 'PAID'
  const resolvedAmountPaid = requestedPaid ? grandTotal : new Prisma.Decimal(0)
  const resolvedAmountDue = requestedPaid ? new Prisma.Decimal(0) : grandTotal
  const initialPaymentStatus = resolveInvoicePaymentStatus({
    amountPaid: Number(resolvedAmountPaid),
    amountDue: Number(resolvedAmountDue),
    dueDate: input.dueDate,
    companyStatus,
    requestedPaymentStatus: requestedPaid ? 'PAID' : input.paymentStatus,
  })

  const enabledCodes = resolveEnabledCurrencyCodes(settings.enabledCurrencies)
  const resolvedCurrency = input.currency ? input.currency.trim().toUpperCase() : resolveDefaultCurrency(enabledCodes)
  if (!enabledCodes.includes(resolvedCurrency)) {
    throw new InvoiceServiceError(`Currency "${resolvedCurrency}" is currently disabled in invoice settings`, 400)
  }
  const recurrence = resolveRecurrence({
    billingType: input.billingType,
    recurrenceEnabled: input.recurrenceEnabled,
    generateDaysBefore: input.generateDaysBefore ?? null,
    recurrenceEndDate: (input.recurrenceEndDate as Date | null | undefined) ?? null,
    issueDate: input.issueDate,
    dueDate: input.dueDate,
  })

  let invoice
  try {
    invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        customerId: input.customerId,
        dealId: input.dealId || null,
        createdById: userId,
        status: companyStatus,
        paymentStatus: initialPaymentStatus,
        billingType: recurrence.billingType,
        recurrenceEnabled: recurrence.recurrenceEnabled,
        generateDaysBefore: recurrence.generateDaysBefore,
        recurrenceEndDate: recurrence.recurrenceEndDate,
        nextGenerateAt: recurrence.nextGenerateAt,
        templateEdition: input.templateEdition || settings.defaultTemplate,
        taxType: input.taxType || 'INTRA_STATE',
        currency: resolvedCurrency,
        issueDate: input.issueDate,
        dueDate: input.dueDate,

        subtotal,
        totalDiscount,
        taxAmount,
        grandTotal,
        amountPaid: resolvedAmountPaid,
        amountDue: resolvedAmountDue,

        notes:
          input.notes !== undefined && input.notes !== null && input.notes.trim() !== ''
            ? input.notes.trim()
            : null,
        terms: input.terms !== undefined ? input.terms : settings.defaultTerms,

        items: {
          create: processedItems,
        },
      },
      include: {
        customer: {
          include: {
            company: true,
            primaryContact: true,
          },
        },
        deal: true,
        items: true,
        payments: true,
      },
    })
  } catch (createErr) {
    if (
      createErr instanceof Prisma.PrismaClientKnownRequestError &&
      createErr.code === 'P2002'
    ) {
      // Allocate next sequence number and retry once
      const fallbackNumber = await getNextInvoiceNumber()
      invoice = await prisma.invoice.create({
        data: {
          invoiceNumber: fallbackNumber,
          customerId: input.customerId,
          dealId: input.dealId || null,
          createdById: userId,
          status: companyStatus,
          paymentStatus: initialPaymentStatus,
          billingType: recurrence.billingType,
          recurrenceEnabled: recurrence.recurrenceEnabled,
          generateDaysBefore: recurrence.generateDaysBefore,
          recurrenceEndDate: recurrence.recurrenceEndDate,
          nextGenerateAt: recurrence.nextGenerateAt,
          templateEdition: input.templateEdition || settings.defaultTemplate,
          taxType: input.taxType || 'INTRA_STATE',
          currency: resolvedCurrency,
          issueDate: input.issueDate,
          dueDate: input.dueDate,

          subtotal,
          totalDiscount,
          taxAmount,
          grandTotal,
          amountPaid: resolvedAmountPaid,
          amountDue: resolvedAmountDue,

          notes:
          input.notes !== undefined && input.notes !== null && input.notes.trim() !== ''
            ? input.notes.trim()
            : null,
          terms: input.terms !== undefined ? input.terms : settings.defaultTerms,

          items: {
            create: processedItems,
          },
        },
        include: {
          customer: {
            include: {
              company: true,
              primaryContact: true,
            },
          },
          deal: true,
          items: true,
          payments: true,
        },
      })
    } else {
      throw createErr
    }
  }

  void logAudit({
    actorId: userId,
    action: 'CREATE',
    entityType: 'Invoice',
    entityId: invoice.id,
    after: invoice,
  })

  return invoice
}

/**
 * Updates an invoice
 */
export async function updateInvoice(id: number, input: UpdateInvoiceInput, userId: number) {
  const existing = await prisma.invoice.findFirst({
    where: { id, deletedAt: null },
    include: { items: true, payments: true, customer: true },
  })
  if (!existing) {
    throw new InvoiceServiceError('Invoice not found or has been deleted', 404)
  }

  const hasRecordedPayments = Boolean(existing.payments && existing.payments.length > 0)
  const hasPayments = hasRecordedPayments || Number(existing.amountPaid) > 0
  if (input.currency && input.currency !== existing.currency) {
    if (hasPayments) {
      throw new InvoiceServiceError('Cannot change currency on an invoice that has recorded or partial payments', 400)
    }
    const settings = await getInvoiceSettings()
    const enabledCodes = resolveEnabledCurrencyCodes(settings.enabledCurrencies)
    if (!enabledCodes.includes(input.currency.trim().toUpperCase())) {
      throw new InvoiceServiceError(`Currency "${input.currency}" is currently disabled in invoice settings`, 400)
    }
  }

  const targetCustId = input.customerId || existing.customerId
  if (input.billingAddress && targetCustId) {
    const cust = await prisma.customer.findUnique({
      where: { id: targetCustId },
      select: { companyId: true },
    })
    if (cust?.companyId) {
      await prisma.company.update({
        where: { id: cust.companyId },
        data: { address: cleanAddress(input.billingAddress) },
      }).catch(() => null)
    }
  }

  const taxType = input.taxType || existing.taxType
  const totalDiscount = input.totalDiscount !== undefined ? input.totalDiscount : Number(existing.totalDiscount)

  let subtotal = existing.subtotal
  let taxAmount = existing.taxAmount
  let grandTotal = existing.grandTotal
  let processedItems = null

  if (input.items && input.items.length > 0) {
    // Validate and sanitize any productServiceIds in items
    const productIds = input.items
      .map((i) => i.productServiceId)
      .filter((id): id is number => typeof id === 'number' && id > 0)
    if (productIds.length > 0) {
      const existingProducts = await prisma.productService.findMany({
        where: { id: { in: productIds } },
        select: { id: true },
      })
      const validIds = new Set(existingProducts.map((p) => p.id))
      for (const item of input.items) {
        if (item.productServiceId && !validIds.has(item.productServiceId)) {
          item.productServiceId = null
        }
      }
    }

    const calc = calculateTotals(input.items, taxType, totalDiscount)
    subtotal = calc.subtotal
    taxAmount = calc.taxAmount
    grandTotal = calc.grandTotal
    processedItems = calc.processedItems
  } else if (input.taxType !== undefined || input.totalDiscount !== undefined) {
    const currentItems = existing.items.map((i) => ({
      itemName: i.itemName,
      hsnCode: i.hsnCode,
      description: i.description,
      quantity: Number(i.quantity),
      unitPrice: Number(i.unitPrice),
      discountPercent: Number(i.discountPercent),
      taxPercent: Number(i.taxPercent),
      productServiceId: i.productServiceId,
    }))
    const calc = calculateTotals(currentItems, taxType, totalDiscount)
    subtotal = calc.subtotal
    taxAmount = calc.taxAmount
    grandTotal = calc.grandTotal
  }

  const hasBeenSent = Boolean(existing.emailSentAt || existing.whatsappSentAt)

  const newStatus = input.status
    ? normalizeCompanyInvoiceStatus(input.status, normalizeCompanyInvoiceStatus(existing.status, 'ISSUED', hasBeenSent), hasBeenSent)
    : normalizeCompanyInvoiceStatus(existing.status, 'ISSUED', hasBeenSent)
  const nextDueDate = (input.dueDate as Date | undefined) ?? existing.dueDate

  let nextAmountPaid = Number(existing.amountPaid)
  let nextAmountDue = Math.max(0, Number((Number(grandTotal) - nextAmountPaid).toFixed(2)))
  if (!hasRecordedPayments) {
    if (input.paymentStatus === 'PAID') {
      nextAmountPaid = Number(grandTotal)
      nextAmountDue = 0
    } else if (input.paymentStatus !== undefined) {
      nextAmountPaid = 0
      nextAmountDue = Number(grandTotal)
    } else if (existing.paymentStatus === 'PAID') {
      nextAmountPaid = Number(grandTotal)
      nextAmountDue = 0
    }
  }

  const newPaymentStatus = resolveInvoicePaymentStatus({
    amountPaid: nextAmountPaid,
    amountDue: nextAmountDue,
    dueDate: nextDueDate,
    companyStatus: newStatus,
    requestedPaymentStatus: !hasRecordedPayments ? input.paymentStatus : undefined,
    existingPaymentStatus: existing.paymentStatus,
  })

  const recurrence = resolveRecurrence({
    billingType: (input.billingType as any) ?? (existing as any).billingType,
    recurrenceEnabled: (input.recurrenceEnabled as any) ?? (existing as any).recurrenceEnabled,
    generateDaysBefore: (input.generateDaysBefore as any) ?? (existing as any).generateDaysBefore,
    recurrenceEndDate: ((input.recurrenceEndDate as Date | null | undefined) ?? (existing as any).recurrenceEndDate) as any,
    issueDate: (input.issueDate as Date | undefined) ?? existing.issueDate,
    dueDate: (input.dueDate as Date | undefined) ?? existing.dueDate,
  })

  const updated = await prisma.$transaction(async (tx) => {
    if (processedItems) {
      await tx.invoiceItem.deleteMany({
        where: { invoiceId: id },
      })

      await tx.invoiceItem.createMany({
        data: processedItems.map((item) => ({
          invoiceId: id,
          ...item,
        })),
      })
    }

    return tx.invoice.update({
      where: { id },
      data: {
        ...(input.customerId ? { customerId: input.customerId } : {}),
        ...(input.dealId !== undefined ? { dealId: input.dealId } : {}),
        ...(input.issueDate ? { issueDate: input.issueDate } : {}),
        ...(input.dueDate ? { dueDate: input.dueDate } : {}),
        status: newStatus,
        paymentStatus: newPaymentStatus,
        billingType: recurrence.billingType,
        recurrenceEnabled: recurrence.recurrenceEnabled,
        generateDaysBefore: recurrence.generateDaysBefore,
        recurrenceEndDate: recurrence.recurrenceEndDate,
        nextGenerateAt: recurrence.nextGenerateAt,
        templateEdition: input.templateEdition || existing.templateEdition,
        taxType,
        ...(input.currency && !hasPayments ? { currency: input.currency } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.terms !== undefined ? { terms: input.terms } : {}),

        subtotal,
        totalDiscount: new Prisma.Decimal(totalDiscount),
        taxAmount,
        grandTotal,
        amountPaid: new Prisma.Decimal(nextAmountPaid),
        amountDue: new Prisma.Decimal(nextAmountDue),
      },
      include: {
        customer: {
          include: {
            company: true,
            primaryContact: true,
          },
        },
        deal: true,
        items: true,
        payments: true,
      },
    })
  })

  void logAudit({
    actorId: userId,
    action: 'UPDATE',
    entityType: 'Invoice',
    entityId: id,
    before: existing,
    after: updated,
  })

  return updated
}

/**
 * List invoices with filtering, pagination and search
 */
export async function listInvoices(input: ListInvoicesInput) {
  const page = Math.max(1, input.page || 1)
  const limit = Math.min(100, Math.max(1, input.limit || 20))
  const skip = (page - 1) * limit
  const todayDate = getUtcTodayDate()

  const andClauses: Prisma.InvoiceWhereInput[] = [{ deletedAt: null }]

  if (input.status) {
    andClauses.push({ status: input.status })
  }

  if (input.paymentStatus) {
    if (input.paymentStatus === 'OVERDUE') {
      andClauses.push({
        OR: [
          { paymentStatus: 'OVERDUE' },
          {
            paymentStatus: 'UNPAID',
            dueDate: { lt: todayDate },
            amountDue: { gt: 0 },
            status: { notIn: ['DRAFT', 'CANCELLED'] },
          },
        ],
      })
    } else if (input.paymentStatus === 'UNPAID') {
      andClauses.push({
        paymentStatus: 'UNPAID',
        OR: [
          { dueDate: { gte: todayDate } },
          { status: { in: ['DRAFT', 'CANCELLED'] } },
          { amountDue: { lte: 0 } },
        ],
      })
    } else {
      andClauses.push({ paymentStatus: input.paymentStatus })
    }
  }

  if (input.customerId) {
    andClauses.push({ customerId: input.customerId })
  }

  if (input.dealId) {
    andClauses.push({ dealId: input.dealId })
  }

  if (input.search) {
    const q = input.search.trim()
    andClauses.push({
      OR: [
        { invoiceNumber: { contains: q, mode: 'insensitive' } },
        { customer: { company: { name: { contains: q, mode: 'insensitive' } } } },
        { customer: { primaryContact: { fullName: { contains: q, mode: 'insensitive' } } } },
        { notes: { contains: q, mode: 'insensitive' } },
      ],
    })
  }

  if (input.startDate || input.endDate) {
    const issueDateFilter: Prisma.DateTimeFilter = {}
    if (input.startDate) {
      issueDateFilter.gte = new Date(input.startDate)
    }
    if (input.endDate) {
      issueDateFilter.lte = new Date(input.endDate)
    }
    andClauses.push({ issueDate: issueDateFilter })
  }

  const where: Prisma.InvoiceWhereInput =
    andClauses.length === 1 ? andClauses[0] : { AND: andClauses }

  const orderBy: any = {}
  orderBy[input.sortBy || 'createdAt'] = input.sortOrder || 'desc'

  const [rawInvoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        customer: {
          include: {
            company: true,
            primaryContact: true,
          },
        },
        deal: {
          select: {
            id: true,
            name: true,
            estimatedValue: true,
            status: true,
          },
        },
        payments: true,
      },
    }),
    prisma.invoice.count({ where }),
  ])

  const invoices = rawInvoices.map((inv) => ({
    ...inv,
    paymentStatus: resolveInvoicePaymentStatus({
      amountPaid: Number(inv.amountPaid || 0),
      amountDue: Number(inv.amountDue || 0),
      dueDate: inv.dueDate,
      companyStatus: inv.status,
      existingPaymentStatus: inv.paymentStatus,
    }),
  }))

  // Summary aggregation (exclude CANCELLED invoices from financial totals)
  const [summaryAggregations, allStatusCounts, paymentSummaryRows] = await Promise.all([
    prisma.invoice.groupBy({
      by: ['status'],
      where: {
        deletedAt: null,
        status: { not: 'CANCELLED' },
      },
      _sum: {
        grandTotal: true,
        amountPaid: true,
        amountDue: true,
      },
      _count: {
        id: true,
      },
    }),
    prisma.invoice.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: {
        id: true,
      },
    }),
    prisma.invoice.findMany({
      where: {
        deletedAt: null,
        status: { not: 'CANCELLED' },
      },
      select: {
        status: true,
        paymentStatus: true,
        amountPaid: true,
        amountDue: true,
        dueDate: true,
      },
    }),
  ])

  const summary = {
    totalInvoiced: 0,
    totalPaid: 0,
    totalOutstanding: 0,
    statusCounts: {} as Record<string, number>,
    paymentStatusCounts: {} as Record<string, number>,
  }

  allStatusCounts.forEach((item) => {
    summary.statusCounts[item.status] = item._count.id
  })

  paymentSummaryRows.forEach((item) => {
    const ps = resolveInvoicePaymentStatus({
      amountPaid: Number(item.amountPaid || 0),
      amountDue: Number(item.amountDue || 0),
      dueDate: item.dueDate,
      companyStatus: item.status,
      existingPaymentStatus: item.paymentStatus,
    })
    summary.paymentStatusCounts[ps] = (summary.paymentStatusCounts[ps] || 0) + 1
  })

  summaryAggregations.forEach((item) => {
    summary.totalInvoiced += Number(item._sum.grandTotal || 0)
    summary.totalPaid += Number(item._sum.amountPaid || 0)
    summary.totalOutstanding += Number(item._sum.amountDue || 0)
  })

  return {
    invoices,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    summary,
  }
}

/**
 * Gets a single invoice by ID
 */
export async function getInvoiceById(id: number) {
  const invoice = await prisma.invoice.findFirst({
    where: { id, deletedAt: null },
    include: {
      customer: {
        include: {
          company: true,
          primaryContact: true,
        },
      },
      deal: true,
      items: true,
      payments: {
        orderBy: { paymentDate: 'desc' },
      },
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  })

  if (!invoice) {
    throw new InvoiceServiceError('Invoice not found', 404)
  }

  return {
    ...invoice,
    paymentStatus: resolveInvoicePaymentStatus({
      amountPaid: Number(invoice.amountPaid || 0),
      amountDue: Number(invoice.amountDue || 0),
      dueDate: invoice.dueDate,
      companyStatus: invoice.status,
      existingPaymentStatus: invoice.paymentStatus,
    }),
  }
}

/**
 * Deletes an invoice
 */
export async function deleteInvoice(id: number, userId: number) {
  const invoice = await prisma.invoice.findFirst({
    where: { id, deletedAt: null },
    include: { payments: true },
  })

  if (!invoice) {
    throw new InvoiceServiceError('Invoice not found or already deleted', 404)
  }

  if (invoice.payments.length > 0) {
    throw new InvoiceServiceError(
      'Cannot delete invoice that has recorded payments. Please void or cancel the invoice instead.',
      400
    )
  }

  await prisma.invoice.update({
    where: { id },
    data: { deletedAt: new Date() },
  })

  void logAudit({
    actorId: userId,
    action: 'DELETE',
    entityType: 'Invoice',
    entityId: id,
    before: invoice,
  })

  return { success: true, message: 'Invoice deleted successfully' }
}

/**
 * Records a payment against an invoice and automatically synchronizes with Cashflow (Expense/Income)
 */
export async function recordInvoicePayment(invoiceId: number, input: RecordPaymentInput, userId: number) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, deletedAt: null },
    include: {
      customer: {
        include: {
          company: true,
          primaryContact: true,
        },
      },
      payments: true,
    },
  })

  if (!invoice) {
    throw new InvoiceServiceError('Invoice not found or has been deleted', 404)
  }

  if (invoice.status === 'CANCELLED') {
    throw new InvoiceServiceError('Cannot record payment for a cancelled invoice', 400)
  }

  if (invoice.paymentStatus === 'PAID' || Number(invoice.amountDue) <= 0) {
    throw new InvoiceServiceError('Invoice is already fully paid', 400)
  }

  const currentAmountDue = Number(invoice.amountDue)
  if (input.amount > currentAmountDue) {
    throw new InvoiceServiceError(
      `Payment amount (${formatInvoiceCurrency(input.amount, invoice.currency)}) exceeds the remaining balance due (${formatInvoiceCurrency(currentAmountDue, invoice.currency)})`,
      400
    )
  }

  const currentAmountPaid = Number(invoice.amountPaid)
  const newAmountPaid = Number((currentAmountPaid + input.amount).toFixed(2))
  const newAmountDue = Math.max(0, Number((Number(invoice.grandTotal) - newAmountPaid).toFixed(2)))
  const newPaymentStatus: InvoicePaymentStatusValue =
    newAmountDue <= 0 ? 'PAID' : 'PARTIALLY_PAID'

  let financialTransactionId: number | null = null

  // Auto-sync to Expense / Financial Management system
  if (input.syncToCashflow) {
    try {
      const clientName = invoice.customer?.company?.name || 'Client'
      const transaction = await createExpense(
        {
          type: 'INCOME',
          title: `Payment for Invoice #${invoice.invoiceNumber}`,
          category: 'Client Payment',
          amount: input.amount,
          transactionDate: input.paymentDate.toISOString(),
          paymentMethod: input.paymentMethod,
          status: 'COMPLETED',
          reference: input.reference || invoice.invoiceNumber,
          description: `Automatic payment record for Invoice #${invoice.invoiceNumber} (${clientName})`,
          customerId: invoice.customerId || undefined,
          dealId: invoice.dealId || undefined,
        },
        userId
      )
      financialTransactionId = transaction.id
    } catch (syncErr) {
      console.error('[InvoiceService] Failed to auto-sync payment to cashflow:', syncErr)
    }
  }

  const payment = await prisma.$transaction(async (tx) => {
    const paymentRecord = await tx.invoicePayment.create({
      data: {
        invoiceId,
        amount: new Prisma.Decimal(input.amount),
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        reference: input.reference || null,
        notes: input.notes || null,
        financialTransactionId,
      },
    })

    await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        amountPaid: new Prisma.Decimal(newAmountPaid),
        amountDue: new Prisma.Decimal(newAmountDue),
        paymentStatus: newPaymentStatus,
      },
    })

    return paymentRecord
  })

  void logAudit({
    actorId: userId,
    action: 'RECORD_PAYMENT',
    entityType: 'Invoice',
    entityId: invoiceId,
    after: {
      payment,
      newAmountPaid,
      newAmountDue,
      newPaymentStatus,
    },
  })

  return payment
}

/**
 * Lists all recorded invoice payments (payment ledger) along with collection totals and open receivables.
 */
export async function listInvoicePayments(input: ListInvoicePaymentsInput) {
  const page = input.page || 1
  const limit = Math.min(100, input.limit || 20)
  const skip = (page - 1) * limit

  const invoiceFilter: Prisma.InvoiceWhereInput = {
    deletedAt: null,
  }
  if (input.customerId) {
    invoiceFilter.customerId = input.customerId
  }

  const where: Prisma.InvoicePaymentWhereInput = {
    invoice: invoiceFilter,
  }

  if (input.paymentMethod) {
    where.paymentMethod = input.paymentMethod
  }

  if (input.startDate || input.endDate) {
    where.paymentDate = {}
    if (input.startDate) {
      where.paymentDate.gte = new Date(
        input.startDate.includes('T') ? input.startDate : `${input.startDate}T00:00:00.000Z`,
      )
    }
    if (input.endDate) {
      where.paymentDate.lte = new Date(
        input.endDate.includes('T') ? input.endDate : `${input.endDate}T23:59:59.999Z`,
      )
    }
  }

  if (input.search) {
    const q = input.search.trim()
    if (q) {
      where.OR = [
        { reference: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { invoice: { invoiceNumber: { contains: q, mode: 'insensitive' } } },
        { invoice: { customer: { company: { name: { contains: q, mode: 'insensitive' } } } } },
        { invoice: { customer: { primaryContact: { fullName: { contains: q, mode: 'insensitive' } } } } },
      ]
    }
  }

  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0))
  const todayDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0))

  const [payments, total, allPaymentsSummary, thisMonthAgg, openInvoicesRows, allLedgerInvoices] = await Promise.all([
    prisma.invoicePayment.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ paymentDate: input.sortOrder || 'desc' }, { id: 'desc' }],
      include: {
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            paymentStatus: true,
            currency: true,
            grandTotal: true,
            amountPaid: true,
            amountDue: true,
            issueDate: true,
            dueDate: true,
            customer: {
              select: {
                id: true,
                company: { select: { id: true, name: true } },
                primaryContact: { select: { id: true, fullName: true, email: true } },
              },
            },
          },
        },
        financialTransaction: {
          select: { id: true, status: true },
        },
      },
    }),
    prisma.invoicePayment.count({ where }),
    prisma.invoicePayment.aggregate({
      where: { invoice: { deletedAt: null } },
      _sum: { amount: true },
      _count: { id: true },
    }),
    prisma.invoicePayment.aggregate({
      where: {
        invoice: { deletedAt: null },
        paymentDate: { gte: monthStart },
      },
      _sum: { amount: true },
    }),
    prisma.invoice.findMany({
      where: {
        deletedAt: null,
        status: { not: 'CANCELLED' },
        paymentStatus: { not: 'PAID' },
        amountDue: { gt: 0 },
      },
      orderBy: [{ dueDate: 'asc' }, { id: 'desc' }],
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        paymentStatus: true,
        currency: true,
        grandTotal: true,
        amountPaid: true,
        amountDue: true,
        issueDate: true,
        dueDate: true,
        customer: {
          select: {
            id: true,
            company: { select: { id: true, name: true } },
            primaryContact: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    }),
    prisma.invoice.findMany({
      where: {
        deletedAt: null,
        status: { not: 'CANCELLED' },
        ...(input.customerId ? { customerId: input.customerId } : {}),
      },
      orderBy: [{ issueDate: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        paymentStatus: true,
        currency: true,
        taxType: true,
        taxAmount: true,
        grandTotal: true,
        amountPaid: true,
        amountDue: true,
        issueDate: true,
        dueDate: true,
        customerId: true,
        customer: {
          select: {
            id: true,
            company: { select: { id: true, name: true } },
            primaryContact: { select: { id: true, fullName: true, email: true } },
          },
        },
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            discountPercent: true,
            taxPercent: true,
            lineTotal: true,
          },
        },
        payments: {
          orderBy: [{ paymentDate: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            amount: true,
            paymentDate: true,
            paymentMethod: true,
            reference: true,
            notes: true,
          },
        },
      },
    }),
  ])

  let totalOutstanding = 0
  let overdueAmount = 0
  let overdueCount = 0

  const openInvoices = openInvoicesRows.map((inv) => {
    const due = Number(inv.amountDue || 0)
    totalOutstanding += due
    const isOverdue = inv.dueDate < todayDate && inv.status !== 'DRAFT'
    if (isOverdue) {
      overdueAmount += due
      overdueCount += 1
    }
    return {
      ...inv,
      isOverdue,
    }
  })

  // Build hierarchical Customer -> Invoices -> Payments ledger tree
  const customerLedgerMap = new Map<
    string,
    {
      customerId: number | null
      companyName: string
      contactName: string | null
      contactEmail: string | null
      currency: string
      mixedCurrencies: boolean
      totalBilled: number
      totalPaid: number
      totalDue: number
      invoiceCount: number
      paymentCount: number
      hasOverdue: boolean
      invoices: Array<{
        id: number
        invoiceNumber: string
        status: string
        paymentStatus: string
        currency: string
        taxType: string
        taxAmount: number
        issueDate: Date
        dueDate: Date
        isOverdue: boolean
        grandTotal: number
        amountPaid: number
        amountDue: number
        taxBreakdown: Array<{
          rate: number
          taxableAmount: number
          taxAmount: number
          cgst: number
          sgst: number
          igst: number
          totalAmount: number
        }>
        payments: Array<{
          id: number
          amount: number
          paymentDate: Date
          paymentMethod: string
          reference: string | null
          notes: string | null
        }>
      }>
    }
  >()

  for (const inv of allLedgerInvoices) {
    const cid = inv.customer?.id ?? inv.customerId ?? null
    const key = cid ? `cust-${cid}` : 'cust-unassigned'
    const companyName = inv.customer?.company?.name || 'Direct / Unassigned Client'
    const contactName = inv.customer?.primaryContact?.fullName || null
    const contactEmail = inv.customer?.primaryContact?.email || null

    const existing = customerLedgerMap.get(key) ?? {
      customerId: cid,
      companyName,
      contactName,
      contactEmail,
      currency: inv.currency || 'INR',
      mixedCurrencies: false,
      totalBilled: 0,
      totalPaid: 0,
      totalDue: 0,
      invoiceCount: 0,
      paymentCount: 0,
      hasOverdue: false,
      invoices: [],
    }

    if (inv.currency && inv.currency !== existing.currency) {
      existing.mixedCurrencies = true
    }

    const grandTotal = Number(inv.grandTotal || 0)
    const amountPaid = Number(inv.amountPaid || 0)
    const amountDue = Number(inv.amountDue || 0)
    const isOverdue = amountDue > 0 && inv.dueDate < todayDate && inv.status !== 'DRAFT'

    existing.totalBilled += grandTotal
    existing.totalPaid += amountPaid
    existing.totalDue += amountDue
    existing.invoiceCount += 1
    existing.paymentCount += inv.payments.length
    if (isOverdue) existing.hasOverdue = true

    const slabMap = new Map<
      number,
      {
        rate: number
        taxableAmount: number
        taxAmount: number
        cgst: number
        sgst: number
        igst: number
        totalAmount: number
      }
    >()

    for (const item of inv.items || []) {
      const qty = Number(item.quantity) || 1
      const price = Number(item.unitPrice) || 0
      const discPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0))
      const rate =
        inv.taxType === 'EXEMPT'
          ? 0
          : Math.round(Math.min(100, Math.max(0, Number(item.taxPercent) || 0)) * 100) / 100

      const rawTotal = qty * price
      const itemDisc = rawTotal * (discPct / 100)
      const taxable = Math.max(0, rawTotal - itemDisc)
      const tax = taxable * (rate / 100)
      const cgst = inv.taxType === 'INTRA_STATE' ? tax / 2 : 0
      const sgst = inv.taxType === 'INTRA_STATE' ? tax / 2 : 0
      const igst = inv.taxType === 'INTER_STATE' ? tax : 0

      const bucket = slabMap.get(rate) ?? {
        rate,
        taxableAmount: 0,
        taxAmount: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalAmount: 0,
      }
      bucket.taxableAmount += taxable
      bucket.taxAmount += tax
      bucket.cgst += cgst
      bucket.sgst += sgst
      bucket.igst += igst
      bucket.totalAmount += taxable + tax
      slabMap.set(rate, bucket)
    }

    const taxBreakdown = Array.from(slabMap.values())
      .sort((a, b) => a.rate - b.rate)
      .map((s) => ({
        rate: s.rate,
        taxableAmount: Math.round(s.taxableAmount * 100) / 100,
        taxAmount: Math.round(s.taxAmount * 100) / 100,
        cgst: Math.round(s.cgst * 100) / 100,
        sgst: Math.round(s.sgst * 100) / 100,
        igst: Math.round(s.igst * 100) / 100,
        totalAmount: Math.round(s.totalAmount * 100) / 100,
      }))

    existing.invoices.push({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      paymentStatus: resolveInvoicePaymentStatus({
        amountPaid,
        amountDue,
        dueDate: inv.dueDate,
        companyStatus: inv.status,
        existingPaymentStatus: inv.paymentStatus,
      }),
      currency: inv.currency || 'INR',
      taxType: inv.taxType,
      taxAmount: Number(inv.taxAmount || 0),
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      isOverdue,
      grandTotal,
      amountPaid,
      amountDue,
      taxBreakdown,
      payments: inv.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount || 0),
        paymentDate: p.paymentDate,
        paymentMethod: p.paymentMethod,
        reference: p.reference,
        notes: p.notes,
      })),
    })

    customerLedgerMap.set(key, existing)
  }

  const customerLedgers = Array.from(customerLedgerMap.values())
    .map((entry) => {
      const totalBilled = Math.round(entry.totalBilled * 100) / 100
      const totalPaid = Math.round(entry.totalPaid * 100) / 100
      const totalDue = Math.round(entry.totalDue * 100) / 100
      const ledgerStatus =
        totalDue <= 0
          ? 'SETTLED'
          : entry.hasOverdue
          ? 'OVERDUE'
          : totalPaid > 0
          ? 'PARTIAL'
          : 'DUE'
      return {
        ...entry,
        totalBilled,
        totalPaid,
        totalDue,
        status: ledgerStatus,
      }
    })
    .sort((a, b) => b.totalDue - a.totalDue || b.totalBilled - a.totalBilled)

  return {
    payments,
    openInvoices,
    customerLedgers,
    summary: {
      totalCollected: Math.round(Number(allPaymentsSummary._sum.amount || 0) * 100) / 100,
      collectedThisMonth: Math.round(Number(thisMonthAgg._sum.amount || 0) * 100) / 100,
      paymentCount: allPaymentsSummary._count.id,
      totalOutstanding: Math.round(totalOutstanding * 100) / 100,
      openInvoicesCount: openInvoices.length,
      overdueAmount: Math.round(overdueAmount * 100) / 100,
      overdueCount,
    },
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

/**
 * Deletes/reverses a recorded invoice payment and restores invoice balance & status.
 */
export async function deleteInvoicePayment(paymentId: number, userId: number) {
  const existing = await prisma.invoicePayment.findUnique({
    where: { id: paymentId },
    include: {
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          grandTotal: true,
          dueDate: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  })

  if (!existing || existing.invoice.deletedAt) {
    throw new InvoiceServiceError('Payment record not found', 404)
  }

  if (existing.invoice.status === 'CANCELLED') {
    throw new InvoiceServiceError('Cannot modify payments on a cancelled invoice', 400)
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.invoicePayment.delete({ where: { id: paymentId } })

    const remainingAgg = await tx.invoicePayment.aggregate({
      where: { invoiceId: existing.invoiceId },
      _sum: { amount: true },
    })

    const grandTotal = Number(existing.invoice.grandTotal || 0)
    const newAmountPaid = Math.round(Number(remainingAgg._sum.amount || 0) * 100) / 100
    const newAmountDue = Math.max(0, Math.round((grandTotal - newAmountPaid) * 100) / 100)

    const newPaymentStatus = resolveInvoicePaymentStatus({
      amountPaid: newAmountPaid,
      amountDue: newAmountDue,
      dueDate: existing.invoice.dueDate,
      companyStatus: existing.invoice.status,
    })

    await tx.invoice.update({
      where: { id: existing.invoiceId },
      data: {
        amountPaid: new Prisma.Decimal(newAmountPaid),
        amountDue: new Prisma.Decimal(newAmountDue),
        paymentStatus: newPaymentStatus,
      },
    })

    if (existing.financialTransactionId) {
      await tx.financialTransaction.updateMany({
        where: { id: existing.financialTransactionId, deletedAt: null },
        data: { deletedAt: new Date() },
      })
    }

    return { paymentId, invoiceId: existing.invoiceId, newAmountPaid, newAmountDue, newPaymentStatus }
  })

  void logAudit({
    actorId: userId,
    action: 'DELETE_PAYMENT',
    entityType: 'Invoice',
    entityId: existing.invoiceId,
    before: existing,
    after: result,
  })

  return result
}

/**
 * Automatically creates an invoice when a Deal is marked WON
 */
export async function generateInvoiceFromDeal(dealId: number, userId: number) {
  const settings = await getInvoiceSettings()
  if (!settings.autoInvoiceOnDealWon) {
    return null
  }

  // Check if invoice already exists for this deal
  const existingInvoice = await prisma.invoice.findFirst({
    where: { dealId, deletedAt: null },
  })
  if (existingInvoice) {
    return existingInvoice
  }

  const deal = await prisma.deal.findUnique({
    where: { id: dealId },
    include: {
      customer: {
        include: {
          company: true,
          primaryContact: true,
        },
      },
      productService: true,
    },
  })

  if (!deal || !deal.customerId || !deal.customer) {
    return null
  }

  const issueDate = new Date()
  const dueDate = new Date()
  dueDate.setDate(dueDate.getDate() + 15)

  const dealValue = Number(deal.closedRevenue || deal.estimatedValue || 0)
  const items = [
    {
      productServiceId: deal.productServiceId || null,
      itemName: deal.productService?.name || `Project: ${deal.name}`,
      description: 'Professional IT products and services delivery',
      quantity: 1,
      unitPrice: dealValue,
      discountPercent: 0,
      taxPercent: 18,
    },
  ]

  const createdInvoice = await createInvoice(
    {
      customerId: deal.customerId,
      dealId: deal.id,
      issueDate,
      dueDate,
      status: 'ISSUED',
      billingType: 'ONE_TIME',
      recurrenceEnabled: false,
      templateEdition: settings.defaultTemplate,
      taxType: 'INTRA_STATE',
      currency: resolveDefaultCurrency(resolveEnabledCurrencyCodes(settings.enabledCurrencies)),
      totalDiscount: 0,
      items,
      notes: `Generated automatically upon winning deal "${deal.name}".`,
      terms: settings.defaultTerms,
    },
    userId
  )

  return createdInvoice
}

/**
 * Generates the PDF buffer for an invoice
 */
export async function generateInvoicePdf(invoiceId: number) {
  const invoice = await getInvoiceById(invoiceId)
  const settings = await getInvoiceSettings()

  const buffer = await generateInvoicePdfBuffer({
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    status: invoice.status,
    paymentStatus: invoice.paymentStatus,
    templateEdition: invoice.templateEdition,
    taxType: invoice.taxType,
    currency: invoice.currency,
    subtotal: Number(invoice.subtotal),
    totalDiscount: Number(invoice.totalDiscount),
    taxAmount: Number(invoice.taxAmount),
    grandTotal: Number(invoice.grandTotal),
    amountPaid: Number(invoice.amountPaid),
    amountDue: Number(invoice.amountDue),
    notes: invoice.notes,
    terms: invoice.terms,
    customer: invoice.customer
      ? {
          companyName: invoice.customer.company?.name || 'Valued Customer',
          contactPerson: invoice.customer.primaryContact?.fullName || null,
          email: invoice.customer.primaryContact?.email || invoice.customer.company?.email || null,
          phone: invoice.customer.primaryContact?.phone || invoice.customer.company?.phone || null,
          address: formatBillingAddress(invoice.customer.company),
          gstin: invoice.customer.company?.gstin || null,
          panNumber: invoice.customer.company?.panNumber || null,
        }
      : null,
    items: invoice.items.map((i) => ({
      itemName: i.itemName,
      hsnCode: i.hsnCode,
      description: i.description,
      quantity: Number(i.quantity),
      unitPrice: Number(i.unitPrice),
      discountPercent: Number(i.discountPercent),
      taxPercent: Number(i.taxPercent),
      lineTotal: Number(i.lineTotal),
    })),
    settings: {
      companyName: settings.companyName,
      companyLogo: settings.companyLogo,
      companyEmail: settings.companyEmail,
      companyPhone: settings.companyPhone,
      whatsappNumber: settings.whatsappNumber,
      addressLine1: settings.addressLine1,
      city: settings.city,
      state: settings.state,
      country: settings.country,
      pincode: settings.pincode,
      gstin: settings.gstin,
      panNumber: settings.panNumber,
      bankName: settings.bankName,
      bankAccountNo: settings.bankAccountNo,
      bankIfsc: settings.bankIfsc,
      bankBranch: settings.bankBranch,
      upiId: settings.upiId,
      brandColor: settings.brandColor,
      defaultNotes: settings.defaultNotes,
      defaultTerms: settings.defaultTerms,
    },
  })

  return {
    buffer,
    filename: `Invoice-${invoice.invoiceNumber.replace(/[/\\]+/g, '-')}.pdf`,
  }
}

/**
 * Generates a tabular Customer Report PDF buffer
 */
export async function generateCustomerReportPdf(filters: {
  search?: string
  status?: 'ALL' | 'OPEN' | 'OVERDUE' | 'SETTLED'
}) {
  const [ledgerData, settings] = await Promise.all([
    listInvoicePayments({ page: 1, limit: 1, sortOrder: 'desc' }),
    getInvoiceSettings(),
  ])

  const q = (filters.search || '').trim().toLowerCase()
  const statusFilter = filters.status || 'ALL'

  const filtered = (ledgerData.customerLedgers || []).filter((l) => {
    if (statusFilter === 'OPEN' && l.totalDue <= 0) return false
    if (statusFilter === 'OVERDUE' && !l.hasOverdue) return false
    if (statusFilter === 'SETTLED' && l.totalDue > 0) return false
    if (!q) return true
    return (
      l.companyName.toLowerCase().includes(q) ||
      (l.contactName && l.contactName.toLowerCase().includes(q)) ||
      (l.contactEmail && l.contactEmail.toLowerCase().includes(q)) ||
      l.invoices.some(
        (inv) =>
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.payments.some((p) => p.reference?.toLowerCase().includes(q))
      )
    )
  })

  const filterParts: string[] = []
  if (statusFilter !== 'ALL') filterParts.push(`Status: ${statusFilter}`)
  if (q) filterParts.push(`Search: "${filters.search?.trim()}"`)

  const todayStr = new Date().toISOString().slice(0, 10)
  const buffer = await generateCustomerReportPdfBuffer({
    companyName: settings.companyName,
    generatedAt: new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    filterLabel: filterParts.length > 0 ? filterParts.join(' • ') : 'All Customer Accounts',
    summary: {
      totalCollected: ledgerData.summary.totalCollected,
      collectedThisMonth: ledgerData.summary.collectedThisMonth,
      totalOutstanding: ledgerData.summary.totalOutstanding,
      overdueAmount: ledgerData.summary.overdueAmount,
    },
    rows: filtered.map((l) => ({
      companyName: l.companyName,
      contactLine: [l.contactName, l.contactEmail].filter(Boolean).join(' • ') || null,
      currency: l.currency,
      invoiceCount: l.invoiceCount,
      paymentCount: l.paymentCount,
      totalBilled: l.totalBilled,
      totalPaid: l.totalPaid,
      totalDue: l.totalDue,
      status: l.status as 'SETTLED' | 'PARTIAL' | 'DUE' | 'OVERDUE',
    })),
  })

  return {
    buffer,
    filename: `Customer-Report-${todayStr}.pdf`,
  }
}

const STANDARD_GST_SLABS = [0, 5, 12, 18, 28]
const GST_SLAB_SHORT: Record<number, string> = {
  0: '0% Exempt',
  5: '5% GST',
  12: '12% GST',
  18: '18% GST',
  28: '28% GST',
}
const GST_TAX_MODE_SHORT: Record<string, string> = {
  INTRA_STATE: 'Intra-State',
  INTER_STATE: 'Inter-State',
  EXEMPT: 'Exempt',
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Generates a tabular Manage GST Report PDF buffer
 */
export async function generateGstReportPdf(filters: {
  currency?: string
  slab?: number | 'ALL'
  search?: string
}) {
  const [ledgerData, settings] = await Promise.all([
    listInvoicePayments({ page: 1, limit: 1, sortOrder: 'desc' }),
    getInvoiceSettings(),
  ])

  const customerLedgers = ledgerData.customerLedgers || []
  const currencySet = new Set<string>()
  for (const l of customerLedgers) {
    for (const inv of l.invoices) {
      if (inv.currency) currencySet.add(inv.currency)
    }
  }
  const availableCurrencies = Array.from(currencySet).sort((a, b) => {
    if (a === 'INR') return -1
    if (b === 'INR') return 1
    return a.localeCompare(b)
  })
  const requestedCurr = filters.currency?.trim().toUpperCase()
  const activeCurrency =
    requestedCurr && availableCurrencies.includes(requestedCurr)
      ? requestedCurr
      : availableCurrencies.includes('INR')
      ? 'INR'
      : availableCurrencies[0] || 'INR'

  interface SlabInvEntry {
    invoiceId: number
    invoiceNumber: string
    companyName: string
    issueDate: string
    taxType: string
    slabRates: number[]
    taxableAmount: number
    cgst: number
    sgst: number
    igst: number
    totalTax: number
    collectedTax: number
    totalAmount: number
  }

  const slabMap = new Map<
    number,
    {
      rate: number
      invoiceIds: Set<number>
      taxableAmount: number
      cgst: number
      sgst: number
      igst: number
      totalTax: number
      collectedTax: number
      totalAmount: number
      invoices: SlabInvEntry[]
    }
  >()

  for (const stdRate of STANDARD_GST_SLABS) {
    slabMap.set(stdRate, {
      rate: stdRate,
      invoiceIds: new Set<number>(),
      taxableAmount: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalTax: 0,
      collectedTax: 0,
      totalAmount: 0,
      invoices: [],
    })
  }

  const allInvoices: SlabInvEntry[] = []

  for (const ledger of customerLedgers) {
    for (const inv of ledger.invoices) {
      if ((inv.currency || 'INR') !== activeCurrency) continue

      const invTotal = Number(inv.grandTotal || 0)
      const paidRatio =
        invTotal > 0 ? Math.min(1, Math.max(0, Number(inv.amountPaid || 0) / invTotal)) : 0

      let invTaxable = 0
      let invCgst = 0
      let invSgst = 0
      let invIgst = 0
      let invTax = 0
      const invRates = new Set<number>()
      const issueDateStr =
        inv.issueDate instanceof Date ? inv.issueDate.toISOString() : String(inv.issueDate || '')

      for (const slab of inv.taxBreakdown || []) {
        const r = Number(slab.rate || 0)
        const slabCollectedTax = slab.taxAmount * paidRatio

        invRates.add(r)
        invTaxable += slab.taxableAmount
        invCgst += slab.cgst
        invSgst += slab.sgst
        invIgst += slab.igst
        invTax += slab.taxAmount

        const entry = slabMap.get(r) ?? {
          rate: r,
          invoiceIds: new Set<number>(),
          taxableAmount: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          totalTax: 0,
          collectedTax: 0,
          totalAmount: 0,
          invoices: [],
        }
        entry.invoiceIds.add(inv.id)
        entry.taxableAmount += slab.taxableAmount
        entry.cgst += slab.cgst
        entry.sgst += slab.sgst
        entry.igst += slab.igst
        entry.totalTax += slab.taxAmount
        entry.collectedTax += slabCollectedTax
        entry.totalAmount += slab.totalAmount
        entry.invoices.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          companyName: ledger.companyName,
          issueDate: issueDateStr,
          taxType: inv.taxType ?? 'INTRA_STATE',
          slabRates: [r],
          taxableAmount: round2(slab.taxableAmount),
          cgst: round2(slab.cgst),
          sgst: round2(slab.sgst),
          igst: round2(slab.igst),
          totalTax: round2(slab.taxAmount),
          collectedTax: round2(slabCollectedTax),
          totalAmount: round2(slab.totalAmount),
        })
        slabMap.set(r, entry)
      }

      allInvoices.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        companyName: ledger.companyName,
        issueDate: issueDateStr,
        taxType: inv.taxType ?? 'INTRA_STATE',
        slabRates: Array.from(invRates).sort((a, b) => a - b),
        taxableAmount: round2(invTaxable),
        cgst: round2(invCgst),
        sgst: round2(invSgst),
        igst: round2(invIgst),
        totalTax: round2(invTax),
        collectedTax: round2(invTax * paidRatio),
        totalAmount: round2(invTotal),
      })
    }
  }

  allInvoices.sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.invoiceId - a.invoiceId)

  const slabs = Array.from(slabMap.values())
    .sort((a, b) => a.rate - b.rate)
    .map((s) => ({
      rate: s.rate,
      label: GST_SLAB_SHORT[s.rate] ?? `${s.rate}% GST`,
      invoiceCount: s.invoiceIds.size,
      taxableAmount: round2(s.taxableAmount),
      cgst: round2(s.cgst),
      sgst: round2(s.sgst),
      igst: round2(s.igst),
      totalTax: round2(s.totalTax),
      collectedTax: round2(s.collectedTax),
      totalAmount: round2(s.totalAmount),
      invoices: [...s.invoices].sort(
        (a, b) => b.issueDate.localeCompare(a.issueDate) || b.invoiceId - a.invoiceId
      ),
    }))

  const totals = slabs.reduce(
    (acc, r) => ({
      taxableAmount: round2(acc.taxableAmount + r.taxableAmount),
      cgst: round2(acc.cgst + r.cgst),
      sgst: round2(acc.sgst + r.sgst),
      igst: round2(acc.igst + r.igst),
      totalTax: round2(acc.totalTax + r.totalTax),
      collectedTax: round2(acc.collectedTax + r.collectedTax),
      totalAmount: round2(acc.totalAmount + r.totalAmount),
    }),
    {
      taxableAmount: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalTax: 0,
      collectedTax: 0,
      totalAmount: 0,
    }
  )

  const activeSlab =
    typeof filters.slab === 'number'
      ? slabs.find((s) => s.rate === filters.slab) ?? null
      : null

  const baseInvoices = activeSlab ? activeSlab.invoices : allInvoices
  const q = (filters.search || '').trim().toLowerCase()
  const visibleInvoices = q
    ? baseInvoices.filter(
        (inv) =>
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.companyName.toLowerCase().includes(q)
      )
    : baseInvoices

  const invoiceTotals = visibleInvoices.reduce(
    (acc, inv) => ({
      taxableAmount: round2(acc.taxableAmount + inv.taxableAmount),
      totalTax: round2(acc.totalTax + inv.totalTax),
      collectedTax: round2(acc.collectedTax + inv.collectedTax),
      totalAmount: round2(acc.totalAmount + inv.totalAmount),
    }),
    { taxableAmount: 0, totalTax: 0, collectedTax: 0, totalAmount: 0 }
  )

  const filterParts: string[] = []
  if (activeSlab) filterParts.push(`Slab: ${activeSlab.label}`)
  if (q) filterParts.push(`Search: "${filters.search?.trim()}"`)

  const todayStr = new Date().toISOString().slice(0, 10)
  const buffer = await generateGstReportPdfBuffer({
    companyName: settings.companyName,
    generatedAt: new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    currency: activeCurrency,
    filterLabel: filterParts.length > 0 ? filterParts.join(' • ') : 'All GST Slabs',
    summary: {
      ...totals,
      pendingTax: Math.max(0, round2(totals.totalTax - totals.collectedTax)),
      totalInvoiceCount: allInvoices.length,
    },
    slabs: slabs.map((s) => ({
      label: s.label,
      invoiceCount: s.invoiceCount,
      taxableAmount: s.taxableAmount,
      cgst: s.cgst,
      sgst: s.sgst,
      igst: s.igst,
      totalTax: s.totalTax,
      collectedTax: s.collectedTax,
      totalAmount: s.totalAmount,
    })),
    invoices: visibleInvoices.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      companyName: inv.companyName,
      issueDate: inv.issueDate,
      taxModeLabel: GST_TAX_MODE_SHORT[inv.taxType] ?? inv.taxType,
      slabLabel: inv.slabRates.map((r) => `${r}%`).join(', '),
      taxableAmount: inv.taxableAmount,
      cgst: inv.cgst,
      sgst: inv.sgst,
      igst: inv.igst,
      totalTax: inv.totalTax,
      collectedTax: inv.collectedTax,
      totalAmount: inv.totalAmount,
    })),
    invoiceTotals,
  })

  return {
    buffer,
    filename: `Manage-GST-Report-${activeCurrency}-${todayStr}.pdf`,
  }
}

/**
 * Sends Invoice via Email with PDF attachment
 */
export async function sendInvoiceEmail(invoiceId: number, input?: SendInvoiceEmailInput) {
  const invoice = await getInvoiceById(invoiceId)
  const settings = await getInvoiceSettings()

  const emailSettings = await prisma.emailSetting.findFirst({
    orderBy: { id: 'asc' },
  })

  const recipient = input?.recipientEmail || invoice.customer?.primaryContact?.email || invoice.customer?.company?.email
  if (!recipient || !recipient.includes('@')) {
    throw new InvoiceServiceError('A valid recipient email address is required', 400)
  }

  const { buffer, filename } = await generateInvoicePdf(invoiceId)

  // Create transporter
  let transporter: any = null
  let fromSender = `"${settings.companyName}" <billing@vibrantick.in>`

  if (emailSettings && emailSettings.smtpHost && emailSettings.smtpPort) {
    const auth = emailSettings.smtpUser
      ? { user: emailSettings.smtpUser, pass: emailSettings.smtpPass }
      : undefined

    transporter = nodemailer.createTransport({
      host: emailSettings.smtpHost,
      port: emailSettings.smtpPort,
      secure: emailSettings.smtpSecure,
      auth,
      connectionTimeout: 10000,
    })

    fromSender = `"${emailSettings.fromName || settings.companyName}" <${
      emailSettings.fromEmail || emailSettings.smtpUser || 'billing@vibrantick.in'
    }>`
  }

  const hasTax =
    invoice.taxType !== 'EXEMPT' &&
    (Number(invoice.taxAmount) > 0 || (invoice.items || []).some((it) => Number(it.taxPercent) > 0))

  const subject =
    input?.subject ||
    `${hasTax ? 'Tax ' : ''}Invoice #${invoice.invoiceNumber} from ${settings.companyName || 'Vibrantick Infotech Solutions'}`

  const clientName = invoice.customer?.primaryContact?.fullName || invoice.customer?.company?.name || 'Client'

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 650px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      <div style="border-bottom: 2px solid ${settings.brandColor || '#1d61e7'}; padding-bottom: 16px; margin-bottom: 20px;">
        <h2 style="color: #0f172a; margin: 0; font-size: 22px;">${settings.companyName}</h2>
        <p style="color: #64748b; margin: 4px 0 0; font-size: 14px;">Official ${hasTax ? 'Tax ' : ''}Invoice & Receipt</p>
      </div>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        Dear <strong>${clientName}</strong>,
      </p>

      <p style="color: #334155; font-size: 15px; line-height: 1.6;">
        ${input?.message || 'Please find attached the official invoice for recent products & services rendered.'}
      </p>

      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin: 20px 0;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr>
            <td style="color: #64748b; padding: 6px 0;"><strong>Invoice Number:</strong></td>
            <td style="color: #0f172a; text-align: right; padding: 6px 0;"><strong>${invoice.invoiceNumber}</strong></td>
          </tr>
          <tr>
            <td style="color: #64748b; padding: 6px 0;">Issue Date:</td>
            <td style="color: #0f172a; text-align: right; padding: 6px 0;">${new Date(invoice.issueDate).toLocaleDateString('en-IN')}</td>
          </tr>
          <tr>
            <td style="color: #64748b; padding: 6px 0;">Due Date:</td>
            <td style="color: #0f172a; text-align: right; padding: 6px 0;">${new Date(invoice.dueDate).toLocaleDateString('en-IN')}</td>
          </tr>
          <tr>
            <td style="color: #64748b; padding: 6px 0;">Total Amount:</td>
            <td style="color: #1d61e7; font-weight: bold; font-size: 16px; text-align: right; padding: 6px 0;">${formatInvoiceCurrency(Number(invoice.grandTotal), invoice.currency)}</td>
          </tr>
          ${
            Number(invoice.amountDue) > 0
              ? `<tr>
                  <td style="color: #dc2626; padding: 6px 0;"><strong>Balance Due:</strong></td>
                  <td style="color: #dc2626; font-weight: bold; text-align: right; padding: 6px 0;">${formatInvoiceCurrency(Number(invoice.amountDue), invoice.currency)}</td>
                </tr>`
              : `<tr>
                  <td style="color: #16a34a; padding: 6px 0;"><strong>Status:</strong></td>
                  <td style="color: #16a34a; font-weight: bold; text-align: right; padding: 6px 0;">PAID IN FULL</td>
                </tr>`
          }
        </table>
      </div>

      <div style="background-color: #f1f5f9; border-radius: 6px; padding: 12px 16px; margin: 20px 0; font-size: 13px; color: #475569;">
        <strong>Bank:</strong> ${settings.bankName || 'HDFC Bank'} | 
        <strong>A/C:</strong> ${settings.bankAccountNo || 'XXXXXXXX'} | 
        <strong>IFSC:</strong> ${settings.bankIfsc || 'HDFC0001234'}<br/>
        ${settings.upiId ? `<strong>UPI ID:</strong> ${settings.upiId}<br/>` : ''}
        ${settings.whatsappNumber ? `<strong>WhatsApp Support:</strong> +91 ${settings.whatsappNumber}` : ''}
      </div>

      <p style="color: #64748b; font-size: 13px; line-height: 1.5;">
        A copy of the invoice is attached in PDF format for your records. If you have any questions, feel free to contact us.
      </p>

      <p style="color: #94a3b8; font-size: 12px; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        Sent automatically from ${settings.companyName || 'Sales CRM'}${settings.whatsappNumber ? ` • Official Support: +91 ${settings.whatsappNumber}` : ''}
      </p>
    </div>
  `

  let dispatchResult = { sent: false, note: '' }

  if (transporter) {
    try {
      await transporter.sendMail({
        from: fromSender,
        to: recipient,
        cc: input?.cc,
        subject,
        html,
        attachments: [
          {
            filename,
            content: buffer,
            contentType: 'application/pdf',
          },
        ],
      })
      dispatchResult = { sent: true, note: 'Email dispatched via configured SMTP transporter with PDF attachment' }
    } catch (err: any) {
      console.error('[InvoiceService] SMTP Send Error:', err)
      dispatchResult = { sent: false, note: `SMTP send failed: ${err.message}` }
    }
  } else {
    dispatchResult = {
      sent: true,
      note: 'Simulated email dispatch (SMTP host not configured yet in Email Settings). PDF rendered successfully.',
    }
  }

  // Only update invoice status and emailSentAt if email was actually dispatched or simulated successfully
  if (dispatchResult.sent) {
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        emailSentAt: new Date(),
        status: invoice.status === 'DRAFT' || invoice.status === 'ISSUED' ? 'SENT' : invoice.status,
      },
    })
  }

  return {
    success: dispatchResult.sent,
    recipient,
    subject,
    ...dispatchResult,
  }
}

/**
 * Dispatches or formats WhatsApp delivery using the sender number configured in WhatsApp Settings
 */
export async function sendInvoiceWhatsApp(invoiceId: number, input?: SendInvoiceWhatsAppInput) {
  const invoice = await getInvoiceById(invoiceId)
  const settings = await getInvoiceSettings()

  const rawPhone = input?.recipientPhone || invoice.customer?.primaryContact?.phone || invoice.customer?.company?.phone
  if (!rawPhone) {
    throw new InvoiceServiceError('A recipient phone number is required for WhatsApp delivery', 400)
  }

  // Clean phone number (numeric digits only)
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '')
  const recipientPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone

  // Fetch WhatsApp settings early so we can use the configured sender number in the message text
  const whatsAppSettings = await prisma.whatsAppSetting.findFirst({
    orderBy: { id: 'asc' },
  })

  // Use the WhatsApp Settings phone number if available, else fall back to InvoiceSetting whatsappNumber
  const officialNumber = settings.whatsappNumber || ''
  const clientName = invoice.customer?.primaryContact?.fullName || invoice.customer?.company?.name || 'Client'

  const messageText =
    input?.customMessage ||
    `Hello ${clientName},

Greetings from *${settings.companyName || 'Vibrantick Infotech Solutions'}*!

Here is your Tax Invoice summary:
📄 *Invoice Number:* ${invoice.invoiceNumber}
📅 *Issue Date:* ${new Date(invoice.issueDate).toLocaleDateString('en-IN')}
⏳ *Due Date:* ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}
💰 *Total Amount:* ${formatInvoiceCurrency(Number(invoice.grandTotal), invoice.currency)}
${Number(invoice.amountDue) > 0 ? `❗ *Balance Due:* ${formatInvoiceCurrency(Number(invoice.amountDue), invoice.currency)}` : '✅ *Status:* PAID'}

🏦 *Bank Details:*
A/C: ${settings.bankAccountNo || 'XXXXXXXX'}
IFSC: ${settings.bankIfsc || 'HDFC0001234'}
${settings.upiId ? `UPI: ${settings.upiId}\n` : ''}
For any queries, reply to this message or call us at +91 ${officialNumber}.
Thank you for your business!`

  // Direct WhatsApp Web / Mobile deep-link
  const directWhatsAppUrl = `https://wa.me/${recipientPhone}?text=${encodeURIComponent(messageText)}`

  let metaApiResult = { dispatchedViaMeta: false, note: '' }

  if (
    whatsAppSettings &&
    whatsAppSettings.phoneNumberId &&
    whatsAppSettings.accessToken &&
    whatsAppSettings.accessToken.trim().length > 0
  ) {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v19.0/${whatsAppSettings.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${whatsAppSettings.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipientPhone,
            type: 'text',
            text: { body: messageText },
          }),
        }
      )

      if (response.ok) {
        metaApiResult = {
          dispatchedViaMeta: true,
          note: `Message dispatched via WhatsApp Cloud API from sender number ${officialNumber}`,
        }
      } else {
        const errorData = await response.json()
        metaApiResult = {
          dispatchedViaMeta: false,
          note: `Meta Cloud API response: ${JSON.stringify(errorData)}`,
        }
      }
    } catch (err: any) {
      metaApiResult = {
        dispatchedViaMeta: false,
        note: `Meta Cloud API network call failed: ${err.message}`,
      }
    }
  } else {
    metaApiResult = {
      dispatchedViaMeta: false,
      note: `Meta Cloud API credentials not configured. Direct WhatsApp dispatch URL is ready to launch (+91 ${officialNumber}).`,
    }
  }

  // Update invoice status and whatsappSentAt if message was dispatched via Meta or direct WhatsApp URL is prepared
  const isDeliveredOrReady = metaApiResult.dispatchedViaMeta || (!whatsAppSettings?.accessToken && directWhatsAppUrl)

  if (isDeliveredOrReady) {
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        whatsappSentAt: new Date(),
        status: invoice.status === 'DRAFT' || invoice.status === 'ISSUED' ? 'SENT' : invoice.status,
      },
    })
  }

  return {
    success: Boolean(isDeliveredOrReady),
    recipientPhone,
    officialSenderNumber: officialNumber,
    directWhatsAppUrl,
    messageText,
    ...metaApiResult,
  }
}

/**
 * Auto-generates monthly recurring invoices for due schedules.
 * Runs from the long-running server scheduler (not Vercel serverless).
 */
export async function processRecurringInvoices(): Promise<{ generated: number }> {
  const now = new Date()
  const due = await prisma.invoice.findMany({
    where: {
      deletedAt: null,
      billingType: 'MONTHLY',
      recurrenceEnabled: true,
      nextGenerateAt: { lte: now },
      OR: [{ recurrenceEndDate: null }, { recurrenceEndDate: { gte: now } }],
    },
    include: { items: true },
    orderBy: { nextGenerateAt: 'asc' },
    take: 50,
  })

  let generated = 0
  for (const src of due) {
    try {
      const nextIssueDate = addMonths(new Date(src.issueDate), 1)
      const nextDueDate = addMonths(new Date(src.dueDate), 1)
      const monthStart = new Date(nextIssueDate.getFullYear(), nextIssueDate.getMonth(), 1)
      const monthEnd = new Date(nextIssueDate.getFullYear(), nextIssueDate.getMonth() + 1, 0, 23, 59, 59, 999)

      const existing = await prisma.invoice.findFirst({
        where: {
          deletedAt: null,
          recurringSourceInvoiceId: src.id,
          issueDate: { gte: monthStart, lte: monthEnd },
        },
        select: { id: true },
      })

      const nextSchedule = addMonths(new Date(src.nextGenerateAt || now), 1)
      const recurrence = resolveRecurrence({
        billingType: 'MONTHLY',
        recurrenceEnabled: true,
        generateDaysBefore: src.generateDaysBefore ?? 5,
        recurrenceEndDate: src.recurrenceEndDate,
        issueDate: nextIssueDate,
        dueDate: nextDueDate,
      })

      if (existing) {
        await prisma.invoice.update({
          where: { id: src.id },
          data: { lastAutoGeneratedAt: now, nextGenerateAt: recurrence.nextGenerateAt ?? nextSchedule },
        })
        continue
      }

      if (src.recurrenceEndDate && nextIssueDate > src.recurrenceEndDate) {
        await prisma.invoice.update({
          where: { id: src.id },
          data: { recurrenceEnabled: false, nextGenerateAt: null },
        })
        continue
      }

      const invoiceNumber = await getNextInvoiceNumber()
      await prisma.invoice.create({
        data: {
          invoiceNumber,
          customerId: src.customerId,
          dealId: src.dealId,
          createdById: src.createdById,
          status: 'ISSUED',
          paymentStatus: 'UNPAID',
          billingType: 'MONTHLY',
          recurrenceEnabled: true,
          generateDaysBefore: src.generateDaysBefore ?? 5,
          recurrenceEndDate: src.recurrenceEndDate,
          nextGenerateAt: recurrence.nextGenerateAt,
          recurringSourceInvoiceId: src.id,
          issueDate: nextIssueDate,
          dueDate: nextDueDate,
          currency: src.currency,
          taxType: src.taxType,
          templateEdition: src.templateEdition,
          subtotal: src.subtotal,
          totalDiscount: src.totalDiscount,
          taxAmount: src.taxAmount,
          grandTotal: src.grandTotal,
          amountPaid: new Prisma.Decimal(0),
          amountDue: src.grandTotal,
          notes: src.notes,
          terms: src.terms,
          items: {
            create: src.items.map((i) => ({
              productServiceId: i.productServiceId,
              itemName: i.itemName,
              hsnCode: i.hsnCode,
              description: i.description,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              discountPercent: i.discountPercent,
              taxPercent: i.taxPercent,
              lineTotal: i.lineTotal,
            })),
          },
        },
      })

      await prisma.invoice.update({
        where: { id: src.id },
        data: { lastAutoGeneratedAt: now, nextGenerateAt: recurrence.nextGenerateAt ?? nextSchedule },
      })
      generated += 1
    } catch (err) {
      console.error('[InvoiceService] Failed to auto-generate recurring invoice for source', src.id, err)
    }
  }

  return { generated }
}
