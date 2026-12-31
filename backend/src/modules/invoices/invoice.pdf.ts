import type PDFDocumentType from 'pdfkit'
import fs from 'fs'
import path from 'path'

// Prefer pdfkit's self-contained CJS bundle (zero external ESM / standard-font file dependencies,
// reliable in Vercel serverless & Node 20/22+), with package require/import fallback.
const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string,
) => Promise<any>

let cachedPdfDocument: typeof PDFDocumentType | null = null

async function loadPdfDocumentClass(): Promise<typeof PDFDocumentType> {
  if (cachedPdfDocument) return cachedPdfDocument

  const standaloneCandidates = [
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../vendor/pdfkit.standalone.js') : '',
    path.resolve(process.cwd(), 'dist/vendor/pdfkit.standalone.js'),
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../node_modules/pdfkit/js/pdfkit.standalone.js') : '',
    path.resolve(process.cwd(), 'node_modules/pdfkit/js/pdfkit.standalone.js'),
    path.resolve(process.cwd(), 'backend/node_modules/pdfkit/js/pdfkit.standalone.js'),
  ].filter(Boolean)

  for (const candidate of standaloneCandidates) {
    try {
      if (fs.existsSync(candidate)) {
        const mod = require(candidate)
        const PDFDocument = mod?.default ?? mod
        if (typeof PDFDocument === 'function') {
          cachedPdfDocument = PDFDocument
          return PDFDocument
        }
      }
    } catch {
      // Fall through to next candidate / standard package resolution
    }
  }

  try {
    const pdfkitMod = require('pdfkit')
    const PDFDocument = pdfkitMod.default ?? pdfkitMod
    const registerStdFonts = pdfkitMod.registerStdFonts ?? PDFDocument?.registerStdFonts
    if (typeof registerStdFonts === 'function') {
      const helvetica = require('pdfkit/standard-fonts/Helvetica')
      const helveticaBold = require('pdfkit/standard-fonts/HelveticaBold')
      const helveticaOblique = require('pdfkit/standard-fonts/HelveticaOblique')
      registerStdFonts(
        helvetica.default ?? helvetica,
        helveticaBold.default ?? helveticaBold,
        helveticaOblique.default ?? helveticaOblique,
      )
    }
    cachedPdfDocument = PDFDocument
    return PDFDocument
  } catch (err: any) {
    if (err?.code !== 'ERR_REQUIRE_ESM') {
      throw err
    }
  }

  const mod = await dynamicImport('pdfkit')
  const PDFDocument = mod.default ?? (mod as unknown as typeof PDFDocumentType)
  const registerStdFonts = mod.registerStdFonts ?? (PDFDocument as any)?.registerStdFonts
  if (typeof registerStdFonts === 'function') {
    const [helvetica, helveticaBold, helveticaOblique] = await Promise.all([
      dynamicImport('pdfkit/standard-fonts/Helvetica'),
      dynamicImport('pdfkit/standard-fonts/HelveticaBold'),
      dynamicImport('pdfkit/standard-fonts/HelveticaOblique'),
    ])
    registerStdFonts(
      helvetica.default ?? helvetica,
      helveticaBold.default ?? helveticaBold,
      helveticaOblique.default ?? helveticaOblique,
    )
  }
  cachedPdfDocument = PDFDocument
  return PDFDocument
}

function resolveAssetBuffer(filename: string): Buffer | null {
  const candidates = [
    path.resolve(process.cwd(), 'backend/assets', filename),
    path.resolve(process.cwd(), 'assets', filename),
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../../backend/assets', filename) : '',
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../../assets', filename) : '',
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../../assets', filename) : '',
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../../assets', filename) : '',
    typeof __dirname !== 'undefined' ? path.resolve(__dirname, '../assets', filename) : '',
    path.resolve('/home/gabrialdeora/Desktop/New VIS PROJECT FOLDER/sales-crm/backend/assets', filename),
    path.resolve('/home/gabrialdeora/Desktop/New VIS PROJECT FOLDER/sales-crm/dashboard/public/logo', filename),
  ].filter(Boolean)

  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) {
        return fs.readFileSync(c)
      }
    } catch {}
  }
  return null
}

async function resolveLogoBuffer(logoStr?: string | null): Promise<Buffer | null> {
  try {
    if (logoStr && typeof logoStr === 'string' && logoStr.trim()) {
      const trimmed = logoStr.trim()

      // Base64 Data URL (e.g. data:image/png;base64,iVBOR...)
      if (trimmed.startsWith('data:image/')) {
        const base64Index = trimmed.indexOf('base64,')
        if (base64Index !== -1) {
          const raw = trimmed.substring(base64Index + 7)
          return Buffer.from(raw, 'base64')
        }
      }

      // HTTP or HTTPS URL
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        const res = await fetch(trimmed)
        if (res.ok) {
          const arr = await res.arrayBuffer()
          return Buffer.from(arr)
        }
      }

      // Local file path
      if (fs.existsSync(trimmed)) {
        return fs.readFileSync(trimmed)
      }
    }

    // Default template logo candidate: vis-logo.png
    const visLogo = resolveAssetBuffer('vis-logo.png')
    if (visLogo) return visLogo

    // Default fallback logo candidates in workspace
    const defaultCandidates = [
      path.resolve(process.cwd(), '../dashboard/public/favicon/favicon.png'),
      path.resolve(process.cwd(), 'dashboard/public/favicon/favicon.png'),
      '/home/gabrialdeora/Desktop/New VIS PROJECT FOLDER/sales-crm/dashboard/public/favicon/favicon.png',
      path.resolve(process.cwd(), 'assets/default-logo.png'),
      path.resolve(process.cwd(), 'backend/assets/default-logo.png'),
    ].filter(Boolean)

    for (const cand of defaultCandidates) {
      if (fs.existsSync(cand)) {
        return fs.readFileSync(cand)
      }
    }
  } catch (err) {
    console.warn('[InvoicePdf] Error resolving logo:', err)
  }
  return null
}

const CURRENCY_WORD_UNITS: Record<
  string,
  { singular: string; plural: string; subSingular: string; subPlural: string }
> = {
  INR: { singular: 'Rupee', plural: 'Rupees', subSingular: 'Paisa', subPlural: 'Paise' },
  USD: { singular: 'US Dollar', plural: 'US Dollars', subSingular: 'Cent', subPlural: 'Cents' },
  EUR: { singular: 'Euro', plural: 'Euros', subSingular: 'Cent', subPlural: 'Cents' },
  GBP: { singular: 'British Pound', plural: 'British Pounds', subSingular: 'Penny', subPlural: 'Pence' },
  AED: { singular: 'UAE Dirham', plural: 'UAE Dirhams', subSingular: 'Fil', subPlural: 'Fils' },
  CAD: { singular: 'Canadian Dollar', plural: 'Canadian Dollars', subSingular: 'Cent', subPlural: 'Cents' },
  AUD: { singular: 'Australian Dollar', plural: 'Australian Dollars', subSingular: 'Cent', subPlural: 'Cents' },
  SGD: { singular: 'Singapore Dollar', plural: 'Singapore Dollars', subSingular: 'Cent', subPlural: 'Cents' },
}

export function numberToWords(num: number, currency: string = 'INR'): string {
  const code = (currency || 'INR').toUpperCase()
  const unit = CURRENCY_WORD_UNITS[code] || {
    singular: code,
    plural: code,
    subSingular: 'Cent',
    subPlural: 'Cents',
  }

  if (isNaN(num) || num <= 0) return `Zero ${unit.plural} Only`

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ]
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  function convertUnderThousand(n: number): string {
    let str = ''
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred '
      n %= 100
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' '
      n %= 10
    }
    if (n > 0) {
      str += ones[n] + ' '
    }
    return str.trim()
  }

  const rounded = Math.round(num * 100) / 100
  let integerPart = Math.floor(rounded)
  let decimalPart = Math.round((rounded - integerPart) * 100)
  if (decimalPart >= 100) {
    integerPart += 1
    decimalPart = 0
  }

  let words = ''
  if (code === 'INR') {
    const crore = Math.floor(integerPart / 10000000)
    const lakh = Math.floor((integerPart % 10000000) / 100000)
    const thousand = Math.floor((integerPart % 100000) / 1000)
    const remainder = integerPart % 1000

    if (crore > 0) words += convertUnderThousand(crore) + ' Crore '
    if (lakh > 0) words += convertUnderThousand(lakh) + ' Lakh '
    if (thousand > 0) words += convertUnderThousand(thousand) + ' Thousand '
    if (remainder > 0) words += convertUnderThousand(remainder) + ' '
  } else {
    const billion = Math.floor(integerPart / 1000000000)
    const million = Math.floor((integerPart % 1000000000) / 1000000)
    const thousand = Math.floor((integerPart % 1000000) / 1000)
    const remainder = integerPart % 1000

    if (billion > 0) words += convertUnderThousand(billion) + ' Billion '
    if (million > 0) words += convertUnderThousand(million) + ' Million '
    if (thousand > 0) words += convertUnderThousand(thousand) + ' Thousand '
    if (remainder > 0) words += convertUnderThousand(remainder) + ' '
  }

  words = words.trim()
  const mainUnit = integerPart === 1 ? unit.singular : unit.plural
  const subUnit = decimalPart === 1 ? unit.subSingular : unit.subPlural

  if (integerPart > 0 && decimalPart > 0) {
    const decWords = convertUnderThousand(decimalPart)
    return `${words} ${mainUnit} and ${decWords} ${subUnit} Only`
  }

  if (integerPart === 0 && decimalPart > 0) {
    const decWords = convertUnderThousand(decimalPart)
    return `${decWords} ${subUnit} Only`
  }

  return `${words || 'Zero'} ${mainUnit} Only`
}

function formatInvoiceDate(d: Date | string): string {
  const date = new Date(d)
  if (isNaN(date.getTime())) return String(d)
  const day = String(date.getDate()).padStart(2, '0')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months[date.getMonth()]
  const year = date.getFullYear()
  return `${day}-${month}-${year}`
}

function parseTermsList(rawTerms?: string | null): string[] {
  if (!rawTerms || typeof rawTerms !== 'string') return []
  const trimmed = rawTerms.trim()
  if (!trimmed) return []

  // 1. If explicit newlines exist
  if (trimmed.includes('\n')) {
    return trimmed
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
  }

  // 2. If numbered clauses like "1. ... 2. ... 3. ..." in a single line
  const numberedSplit = trimmed.split(/(?:^|\s+)(?=(?:[0-9]+[\.\)]|\([0-9]+\))\s+)/)
  if (numberedSplit.length > 1) {
    return numberedSplit
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
  }

  // 3. If semicolon-separated bullet clauses
  if (trimmed.includes(';') && trimmed.split(';').length > 1) {
    return trimmed
      .split(';')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
  }

  return [trimmed]
}

function cleanTermClause(term: string): string {
  return term
    .replace(/^(?:[0-9]+[\.\)]|\([0-9]+\))\s*/, '')
    .replace(/^[-•*]\s*/, '')
    .trim()
}

interface InvoicePdfData {
  invoiceNumber: string
  issueDate: Date | string
  dueDate: Date | string
  status: string
  paymentStatus?: string
  templateEdition: string
  taxType: string
  currency: string
  subtotal: number
  totalDiscount: number
  taxAmount: number
  grandTotal: number
  amountPaid: number
  amountDue: number
  notes?: string | null
  terms?: string | null
  customer?: {
    companyName?: string | null
    contactPerson?: string | null
    email?: string | null
    phone?: string | null
    address?: string | null
    gstin?: string | null
    panNumber?: string | null
  } | null
  items: Array<{
    itemName: string
    hsnCode?: string | null
    description?: string | null
    quantity: number
    unitPrice: number
    discountPercent: number
    taxPercent: number
    lineTotal: number
  }>
  settings: {
    companyName: string
    companyLogo?: string | null
    companyEmail?: string | null
    companyPhone?: string | null
    whatsappNumber?: string | null
    addressLine1?: string | null
    city?: string | null
    state?: string | null
    country?: string | null
    pincode?: string | null
    gstin?: string | null
    panNumber?: string | null
    bankName?: string | null
    bankAccountNo?: string | null
    bankIfsc?: string | null
    bankBranch?: string | null
    upiId?: string | null
    brandColor?: string | null
    defaultNotes?: string | null
    defaultTerms?: string | null
  }
}

export function resolveOrderNotice(
  terms?: string | null,
  defaultTerms?: string | null,
  companyName?: string | null
): string {
  const candidates = [terms, defaultTerms].filter(Boolean) as string[]

  for (const cand of candidates) {
    const lines = cand
      .split('\n')
      .map((l) => l.replace(/^[•\s\d.-]+/, '').trim())
      .filter(Boolean)

    const matched = lines.find((l) =>
      /^order to be placed/i.test(l) || /^in favor of/i.test(l)
    )
    if (matched) {
      return matched
    }
  }

  const companyUpper = (companyName || 'Vibrantick Infotech Solutions').toUpperCase()
  return `Order to be Placed - In favor of ${companyUpper}`
}

function getPdfCurrency(currency?: string): { code: string; label: string; locale: string } {
  const c = (currency || 'INR').toUpperCase()
  switch (c) {
    case 'USD':
      return { code: 'USD', label: '$', locale: 'en-US' }
    case 'EUR':
      return { code: 'EUR', label: 'EUR', locale: 'de-DE' }
    case 'GBP':
      return { code: 'GBP', label: 'GBP', locale: 'en-GB' }
    case 'AED':
      return { code: 'AED', label: 'AED', locale: 'en-AE' }
    case 'CAD':
      return { code: 'CAD', label: 'CA$', locale: 'en-CA' }
    case 'AUD':
      return { code: 'AUD', label: 'AU$', locale: 'en-AU' }
    case 'SGD':
      return { code: 'SGD', label: 'SG$', locale: 'en-SG' }
    case 'INR':
    default:
      return { code: 'INR', label: 'Rs.', locale: 'en-IN' }
  }
}

function formatPdfAmount(
  amount: number,
  pdfCurr: { code: string; label: string; locale: string },
  withInrSuffix = false
): string {
  const formatted = Number(amount || 0).toLocaleString(pdfCurr.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  if (pdfCurr.code === 'INR') {
    return `RS. ${formatted}${withInrSuffix ? '/-' : ''}`
  }
  return pdfCurr.label === '$' ? `$${formatted}` : `${pdfCurr.label} ${formatted}`
}

export async function generateInvoicePdfBuffer(data: InvoicePdfData): Promise<Buffer> {
  const PDFDocument = await loadPdfDocumentClass()
  const logoBuffer = await resolveLogoBuffer(data.settings.companyLogo)
  const msmeBadgeBuffer = resolveAssetBuffer('msme-iso-badge.png')
  const authSignatoryBuffer = resolveAssetBuffer('auth-signatory.png')

  const hasTax =
    data.taxType !== 'EXEMPT' &&
    (data.taxAmount > 0 || data.items.some((it) => Number(it.taxPercent) > 0))

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margins: { top: 40, bottom: 25, left: 40, right: 40 },
        size: 'A4',
        info: {
          Title: `Invoice - ${data.invoiceNumber}`,
          Author: data.settings.companyName || 'Vibrantick Infotech Solutions',
          Subject: `${hasTax ? 'Tax ' : ''}Invoice ${data.invoiceNumber}`,
        },
      })

      const buffers: Buffer[] = []
      doc.on('data', (chunk) => buffers.push(chunk))
      doc.on('end', () => resolve(Buffer.concat(buffers)))
      doc.on('error', (err) => reject(err))

      const accent = data.settings.brandColor || '#1d61e7'
      const darkText = '#0f172a'
      const mutedText = '#64748b'
      const lightBg = '#f8fafc'
      const borderColor = '#cbd5e1'
      const pdfCurr = getPdfCurrency(data.currency)

      // ==========================================
      // 1. HEADER SECTION (Brand & Invoice Badge)
      // ==========================================
      const headerTop = 40

      // Top-Left: Company Logo
      if (logoBuffer) {
        try {
          doc.image(logoBuffer, 40, headerTop, { fit: [160, 44] })
        } catch (imgErr) {
          console.warn('[InvoicePdf] doc.image logo error:', imgErr)
          doc.font('Helvetica-Bold').fontSize(16).fillColor(darkText).text(data.settings.companyName || 'Vibrantick Infotech Solutions', 40, headerTop)
        }
      } else {
        doc.font('Helvetica-Bold').fontSize(16).fillColor(darkText).text(data.settings.companyName || 'Vibrantick Infotech Solutions', 40, headerTop)
      }

      // Directly below Logo: Invoice No: VIS/...
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor(darkText)
        .text('Invoice No: ', 40, headerTop + 52, { continued: true })
        .font('Helvetica')
        .text(data.invoiceNumber)

      // Top-Right: MSME & ISO Certification Badge
      if (msmeBadgeBuffer) {
        try {
          doc.image(msmeBadgeBuffer, 425, headerTop, { fit: [130, 48] })
        } catch (bErr) {
          console.warn('[InvoicePdf] doc.image msme badge error:', bErr)
        }
      }

      // Right Column Metadata: GSTIN, Date
      const rightMetaX = 375
      const rightMetaWidth = 180
      let metaY = headerTop + 52

      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(darkText)
      doc.text(`GSTIN- ${data.settings.gstin || '03BINPR6900A1ZK'}`, rightMetaX, metaY, { width: rightMetaWidth, align: 'right' })
      metaY += 12

      doc.font('Helvetica').fontSize(8.5).fillColor(darkText)
      doc.text(`Date: ${formatInvoiceDate(data.issueDate)}`, rightMetaX, metaY, { width: rightMetaWidth, align: 'right' })
      metaY += 14

      // Divider Line between Header and Bill To
      const billSectionY = Math.max(headerTop + 68, metaY)
      doc.moveTo(40, billSectionY).lineTo(555, billSectionY).strokeColor('#e2e8f0').lineWidth(0.75).stroke()

      // ==========================================
      // 2. CLIENT INFO & INVOICE TIMELINE (Matching Webview)
      // ==========================================
      const clientTop = billSectionY + 12

      // Left Column: Billed To (Clean open layout matching webview)
      const leftColX = 40
      const leftColWidth = 280
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#94a3b8').text('BILLED TO', leftColX, clientTop)

      const clientName = data.customer?.companyName || 'Valued Client'
      doc.font('Helvetica-Bold').fontSize(11).fillColor(darkText).text(clientName, leftColX, clientTop + 12, { width: leftColWidth })
      const clientNameHeight = doc.heightOfString(clientName, { width: leftColWidth })

      let clientCursorY = clientTop + 12 + clientNameHeight + 2
      if (data.customer?.contactPerson) {
        doc.font('Helvetica').fontSize(8).fillColor('#475569').text(`Attn: ${data.customer.contactPerson}`, leftColX, clientCursorY, { width: leftColWidth })
        clientCursorY += 11
      }
      if (data.customer?.email) {
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(data.customer.email, leftColX, clientCursorY, { width: leftColWidth })
        clientCursorY += 11
      }
      if (data.customer?.phone) {
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(data.customer.phone, leftColX, clientCursorY, { width: leftColWidth })
        clientCursorY += 11
      }
      if (data.customer?.address) {
        doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text(data.customer.address, leftColX, clientCursorY, { width: leftColWidth, lineGap: 1.5 })
        clientCursorY += doc.heightOfString(data.customer.address, { width: leftColWidth, lineGap: 1.5 }) + 2
      }
      if (data.customer?.gstin) {
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475569').text(`GSTIN: ${data.customer.gstin}`, leftColX, clientCursorY, { width: leftColWidth })
        clientCursorY += 11
      }
      if (data.customer?.panNumber) {
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475569').text(`PAN: ${data.customer.panNumber}`, leftColX, clientCursorY, { width: leftColWidth })
        clientCursorY += 11
      }

      // Right Column: Invoice Timeline (Matching Webview)
      const rightTimelineX = 355
      const rightTimelineWidth = 200
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#94a3b8').text('INVOICE TIMELINE', rightTimelineX, clientTop, { width: rightTimelineWidth, align: 'right' })

      let timeY = clientTop + 14
      const addTimelineRow = (label: string, val: string) => {
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(`${label}:`, rightTimelineX, timeY, { width: 110, align: 'right' })
        doc.font('Helvetica-Bold').fontSize(8).fillColor(darkText).text(val, rightTimelineX + 115, timeY, { width: 85, align: 'right' })
        timeY += 13
      }
      addTimelineRow('Issue Date', formatInvoiceDate(data.issueDate))
      addTimelineRow('Due Date', formatInvoiceDate(data.dueDate))
      if (hasTax) {
        addTimelineRow('GST Tax Mode', data.taxType.replace('_', ' '))
      }

      const clientSectionBottom = Math.max(clientCursorY, timeY) + 6
      doc.moveTo(40, clientSectionBottom).lineTo(555, clientSectionBottom).strokeColor('#f1f5f9').lineWidth(0.75).stroke()

      // ==========================================
      // 3. LINE ITEMS TABLE (Clean Minimalist Matching Webview)
      // ==========================================
      // 3. LINE ITEMS TABLE (Solid Brand Accent Header Bar)
      // ==========================================
      const hasItemDiscount = data.items.some((it) => Number(it.discountPercent) > 0)
      const tableTop = clientSectionBottom + 10
      const tableHeaderHeight = 20
      const extraCols = (hasItemDiscount ? 1 : 0) + (hasTax ? 1 : 0)
      const rateX = extraCols === 2 ? 316 : extraCols === 1 ? 360 : 404
      const rateWidth = 60
      const qtyX = rateX - 36
      const hsnX = qtyX - 52
      const descWidth = hsnX - 53
      const discX = hasTax ? 380 : 424
      const discWidth = 40

      // Table Header Bar (Original accent background with bold white text)
      doc.rect(40, tableTop, 515, tableHeaderHeight).fill(accent)

      doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff')
      doc.text('ITEM & DESCRIPTION', 48, tableTop + 6, { width: descWidth })
      doc.text('HSN CODE', hsnX, tableTop + 6, { width: 48, align: 'center' })
      doc.text('QTY', qtyX, tableTop + 6, { width: 32, align: 'center' })
      doc.text(`RATE (${pdfCurr.label})`, rateX, tableTop + 6, { width: rateWidth, align: 'right' })
      if (hasItemDiscount) {
        doc.text('DISC %', discX, tableTop + 6, { width: discWidth, align: 'center' })
      }
      if (hasTax) {
        doc.text('TAX %', 424, tableTop + 6, { width: 40, align: 'center' })
      }
      doc.text(`TOTAL (${pdfCurr.label})`, 468, tableTop + 6, { width: 79, align: 'right' })

      let itemY = tableTop + tableHeaderHeight + 1
      data.items.forEach((item, index) => {
        doc.font('Helvetica-Bold').fontSize(8.5)
        const nameHeight = doc.heightOfString(item.itemName, { width: descWidth })
        let descHeight = 0
        if (item.description && item.description.trim()) {
          doc.font('Helvetica').fontSize(7.5)
          descHeight = doc.heightOfString(item.description.trim(), { width: descWidth }) + 1
        }
        const rowHeight = Math.max(26, nameHeight + descHeight + 10)

        // Alternating row background
        const rowBg = index % 2 === 0 ? '#ffffff' : '#f8fafc'
        doc.rect(40, itemY, 515, rowHeight).fill(rowBg)
        doc.moveTo(40, itemY + rowHeight).lineTo(555, itemY + rowHeight).strokeColor('#e2e8f0').lineWidth(0.75).stroke()

        // Name & Description
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(darkText)
        doc.text(item.itemName, 48, itemY + 5, { width: descWidth })
        if (item.description && item.description.trim()) {
          doc.font('Helvetica').fontSize(7.5).fillColor(mutedText)
          doc.text(item.description.trim(), 48, itemY + 5 + nameHeight + 1, { width: descWidth })
        }

        const midY = itemY + 6
        // HSN CODE
        doc.font('Helvetica').fontSize(8).fillColor(darkText)
        doc.text(item.hsnCode?.trim() || '—', hsnX, midY, { width: 48, align: 'center' })

        // Quantity
        doc.font('Helvetica').fontSize(8.5).fillColor(darkText)
        doc.text(item.quantity.toString(), qtyX, midY, { width: 32, align: 'center' })
        
        // Rate
        doc.text(
          item.unitPrice.toLocaleString(pdfCurr.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          rateX,
          midY,
          {
            width: rateWidth,
            align: 'right',
          }
        )
        
        // Discount & Tax
        doc.font('Helvetica').fontSize(8).fillColor('#64748b')
        if (hasItemDiscount) {
          doc.text(`${item.discountPercent}%`, discX, midY, { width: discWidth, align: 'center' })
        }
        if (hasTax) {
          doc.text(`${item.taxPercent}%`, 424, midY, { width: 40, align: 'center' })
        }

        // Total
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(darkText).text(
          item.lineTotal.toLocaleString(pdfCurr.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          468,
          midY,
          {
            width: 79,
            align: 'right',
          }
        )

        itemY += rowHeight
      })

      // ==========================================
      // 4. TOTALS & SUMMARY FOOTER (Exact Webview Match)
      // ==========================================
      // Anchor summary & signatory proportionally so they sit comfortably above Terms & Instructions
      const summaryTop = Math.max(itemY + 16, 495)

      // Left Column: Thank You Note & Space for Signature (Dynamic Note)
      const leftFootX = 40
      const leftFootWidth = 240
      const isCustomNote =
        Boolean(data.notes &&
        data.notes.trim().length > 0 &&
        data.notes.trim() !== 'Thank you for partnering with Vibrantick Infotech Solutions.' &&
        data.notes.trim() !== 'Thank you and looking forward to a fruitful relationship with our company.')

      const thankYouNote =
        (isCustomNote ? data.notes?.trim() : null) ||
        data.settings.defaultNotes?.trim() ||
        data.notes?.trim() ||
        'Thank you and looking forward to a fruitful relationship with our company.'

      doc
        .font('Helvetica-Oblique')
        .fontSize(8)
        .fillColor('#475569')
        .text(thankYouNote, leftFootX, summaryTop, {
          width: leftFootWidth,
          lineGap: 2,
        })

      const noteHeight = doc.heightOfString(thankYouNote, { width: leftFootWidth, lineGap: 2 })

      // Designated Signature Space (Positioned right above Terms & Instructions)
      const signY = summaryTop + Math.max(noteHeight + 14, 28)
      const signLineY = signY + 38
      doc.dash(3, { space: 3 }).moveTo(leftFootX, signLineY).lineTo(leftFootX + 130, signLineY).strokeColor('#cbd5e1').lineWidth(0.8).stroke().undash()
      
      doc.font('Helvetica-Bold').fontSize(8).fillColor(darkText).text('Auth. Signatory', leftFootX, signLineY + 6)
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text('Rakesh Kumar Rai\nFounder & CEO', leftFootX, signLineY + 18)
      const signBottom = signLineY + 36

      // Right Column: Totals & Tax Calculations
      const totLabelX = 345
      const totValX = 445
      const totValWidth = 110
      let tY = summaryTop

      const addTotalLine = (label: string, valueStr: string, isBold = false) => {
        doc
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(isBold ? 9.5 : 8.5)
          .fillColor(isBold ? darkText : '#475569')
          .text(label, totLabelX, tY, { width: 95 })

        doc
          .font(isBold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(isBold ? 9.5 : 8.5)
          .fillColor(darkText)
          .text(valueStr, totValX, tY, { width: totValWidth, align: 'right' })

        tY += 13
      }

      addTotalLine('Sub Total:', formatPdfAmount(data.subtotal, pdfCurr, true))
      if (data.totalDiscount > 0 && data.subtotal > 0) {
        const discPct = ((data.totalDiscount / data.subtotal) * 100).toFixed(2)
        addTotalLine('Discount:', `${discPct}%`)
      }

      if (data.taxType !== 'EXEMPT' && data.taxAmount > 0) {
        const taxableRates = Array.from(
          new Set(
            data.items
              .map((i) => Number(i.taxPercent) || 0)
              .filter((r) => r > 0)
          )
        )
        const singleRate = taxableRates.length === 1 ? taxableRates[0] : null
        const fmtRate = (r: number) => `${Number(r.toFixed(2))}%`

        if (data.taxType === 'INTER_STATE') {
          addTotalLine(
            singleRate ? `IGST (${fmtRate(singleRate)}):` : 'IGST:',
            formatPdfAmount(data.taxAmount, pdfCurr)
          )
        } else {
          const halfTax = data.taxAmount / 2
          addTotalLine(
            singleRate ? `SGST (${fmtRate(singleRate / 2)}):` : 'SGST:',
            formatPdfAmount(halfTax, pdfCurr)
          )
          addTotalLine(
            singleRate ? `CGST (${fmtRate(singleRate / 2)}):` : 'CGST:',
            formatPdfAmount(halfTax, pdfCurr)
          )
        }
      }

      // Total Amount line
      doc.moveTo(totLabelX - 5, tY + 2).lineTo(555, tY + 2).strokeColor('#cbd5e1').lineWidth(0.75).stroke()
      tY += 6
      addTotalLine('Total Amount:', formatPdfAmount(data.grandTotal, pdfCurr, true), true)
      tY += 3

      // Total Amount In Words (Increased by 20% of previous size)
      doc.font('Helvetica-Bold').fontSize(10.8).fillColor('#64748b').text('Total Amount In Words:', totLabelX - 50, tY, { width: 260, align: 'right' })
      tY += 13.5
      const wordsText = numberToWords(data.grandTotal, data.currency)
      doc.font('Helvetica-Bold').fontSize(12).fillColor(darkText).text(wordsText, totLabelX - 50, tY, {
        width: 260,
        align: 'right',
        lineGap: 2,
      })
      const wordsHeight = doc.heightOfString(wordsText, { width: 260, lineGap: 2 })
      tY += wordsHeight + 4

      // Client-Facing Status Stamp (Company statuses DRAFT/PENDING/ISSUED/SENT are omitted from PDF)
      const companyStatus = (data.status || '').trim().toUpperCase()
      const paymentStatus = (data.paymentStatus || '').trim().toUpperCase()
      const clientStampRaw =
        companyStatus === 'CANCELLED'
          ? 'CANCELLED'
          : paymentStatus && paymentStatus !== 'UNPAID'
          ? paymentStatus
          : !paymentStatus && !new Set(['DRAFT', 'PENDING', 'ISSUED', 'SENT']).has(companyStatus)
          ? companyStatus
          : ''

      if (clientStampRaw) {
        const stampText = clientStampRaw.replace(/_/g, ' ')

        let stampColor = '#1d61e7'
        if (clientStampRaw === 'PAID') stampColor = '#15803d'
        else if (clientStampRaw === 'OVERDUE' || clientStampRaw === 'CANCELLED') stampColor = '#dc2626'
        else if (clientStampRaw === 'PARTIALLY_PAID') stampColor = '#d97706'

        doc.font('Helvetica-Bold').fontSize(14)
        const measuredWidth = doc.widthOfString(stampText, { characterSpacing: 1.5 })
        const stampWidth = Math.max(104, Math.ceil(measuredWidth) + 26)
        const stampHeight = 31
        const stampX = 555 - stampWidth
        const stampY = tY + 4
        const centerX = stampX + stampWidth / 2
        const centerY = stampY + stampHeight / 2

        doc.save()
        doc.rotate(-9, { origin: [centerX, centerY] })
        doc.roundedRect(stampX, stampY, stampWidth, stampHeight, 4).lineWidth(2).strokeColor(stampColor).stroke()
        doc.font('Helvetica-Bold').fontSize(14).fillColor(stampColor).text(stampText, stampX, stampY + 8, {
          width: stampWidth,
          align: 'center',
          lineBreak: false,
          characterSpacing: 1.5,
        })
        doc.restore()
        tY += stampHeight + 8
      }

      // ==========================================
      // 5. FOOTER: TERMS & INSTRUCTIONS AND CONTACT (Directly below Auth. Signatory & Totals)
      // ==========================================
      // Terms & Instructions sits right below Auth. Signatory and Totals as a unified footer area
      const sectionTop = Math.max(signBottom + 16, tY + 14)

      // Section Heading: Terms & Instructions (Larger Prominent Size)
      doc.font('Helvetica-Bold').fontSize(13).fillColor(darkText).text('Terms & Instructions', 40, sectionTop)

      // Clean horizontal divider line right below Terms & Instructions across the page
      const sectionLineY = sectionTop + 18
      doc.moveTo(40, sectionLineY).lineTo(555, sectionLineY).strokeColor('#cbd5e1').lineWidth(0.75).stroke()

      // Left Column: Terms & Bank Details (Open layout, fully dynamic)
      let termLineY = sectionLineY + 7
      const orderNotice = resolveOrderNotice(data.terms, data.settings.defaultTerms, data.settings.companyName)
      doc.font('Helvetica').fontSize(8.5).fillColor(darkText).text(orderNotice, 40, termLineY, { width: 310 })
      termLineY += 12

      doc.font('Helvetica-Bold').fontSize(8.8).fillColor(darkText).text('Payment Details -', 40, termLineY)
      termLineY += 11

      const addPayDetail = (label: string, val: string) => {
        doc.font('Helvetica').fontSize(8.2).fillColor(darkText).text(`${label} - ${val}`, 52, termLineY, { width: 298 })
        termLineY += 10.5
      }
      addPayDetail('Name', data.settings.companyName || 'Vibrantick Infotech Solutions')
      addPayDetail('Acc No.', data.settings.bankAccountNo || '50200012345678')
      addPayDetail('IFSC Code', data.settings.bankIfsc || 'HDFC0001234')
      addPayDetail('Bank Name', data.settings.bankName || 'HDFC Bank')
      addPayDetail('Branch Name', data.settings.bankBranch || 'IT Park Branch')

      // Right Column: Contact Details with Icon Badges (Open layout, fully dynamic)
      const contactX = 385
      const textX = contactX + 18
      let contactLineY = sectionLineY + 7

      // Helper to draw square icon badge
      const drawIconBox = (boxX: number, boxY: number) => {
        doc.roundedRect(boxX, boxY, 12, 12, 2).strokeColor('#64748b').lineWidth(0.6).stroke()
      }

      // 1. Phone
      drawIconBox(contactX, contactLineY - 1)
      doc.save()
      doc.lineWidth(1.2).strokeColor('#334155').lineCap('round')
      doc.moveTo(contactX + 3.5, contactLineY + 2.5).lineTo(contactX + 5, contactLineY + 2.5).lineTo(contactX + 4.5, contactLineY + 4.5).lineTo(contactX + 6.5, contactLineY + 6.5).lineTo(contactX + 8.5, contactLineY + 6).lineTo(contactX + 8.5, contactLineY + 7.5)
      doc.stroke()
      doc.restore()
      doc.font('Helvetica').fontSize(8.2).fillColor(darkText).text(data.settings.companyPhone || '+91 8699792040', textX, contactLineY)
      contactLineY += 14

      // 2. Mobile
      drawIconBox(contactX, contactLineY - 1)
      doc.roundedRect(contactX + 3.5, contactLineY + 1.5, 5, 7.5, 1).strokeColor('#334155').lineWidth(0.8).stroke()
      doc.moveTo(contactX + 5, contactLineY + 7).lineTo(contactX + 7, contactLineY + 7).strokeColor('#334155').lineWidth(0.5).stroke()
      doc.font('Helvetica').fontSize(8.2).fillColor(darkText).text(data.settings.whatsappNumber || '8699792040', textX, contactLineY)
      contactLineY += 14

      // 3. Email
      drawIconBox(contactX, contactLineY - 1)
      doc.rect(contactX + 2.5, contactLineY + 2.5, 7.5, 5.5).strokeColor('#334155').lineWidth(0.7).stroke()
      doc.moveTo(contactX + 2.5, contactLineY + 2.5).lineTo(contactX + 6.2, contactLineY + 5.2).lineTo(contactX + 10, contactLineY + 2.5).strokeColor('#334155').lineWidth(0.7).stroke()
      doc.font('Helvetica').fontSize(8.2).fillColor(darkText).text(data.settings.companyEmail || 'info@vibrantick.in', textX, contactLineY)
      contactLineY += 14

      // 4. Address
      const addrLine = [
        data.settings.addressLine1 || 'Prosperity Square, Phase 8b',
        data.settings.city ? (data.settings.city.toLowerCase().includes('sector') ? data.settings.city : `Sector 74, ${data.settings.city}`) : 'Sector 74, Mohali',
        data.settings.state || 'Punjab',
      ].filter(Boolean).join(', ')
      drawIconBox(contactX, contactLineY - 1)
      doc.circle(contactX + 6, contactLineY + 4, 2).strokeColor('#334155').lineWidth(0.7).stroke()
      doc.moveTo(contactX + 4.2, contactLineY + 4.8).lineTo(contactX + 6, contactLineY + 8).lineTo(contactX + 7.8, contactLineY + 4.8).strokeColor('#334155').lineWidth(0.7).stroke()
      doc.font('Helvetica').fontSize(8).fillColor(darkText).text(addrLine, textX, contactLineY, { width: 145, lineGap: 1.5 })
      const addrH = doc.heightOfString(addrLine, { width: 145, lineGap: 1.5 })
      contactLineY += addrH + 4

      // ==========================================
      // 6. TRUE PAGE FOOTER STRIP
      // ==========================================
      const footerDividerY = Math.max(termLineY + 8, contactLineY + 8, 770)
      doc.moveTo(40, footerDividerY).lineTo(555, footerDividerY).strokeColor('#cbd5e1').lineWidth(0.5).stroke()

      doc.font('Helvetica-Bold').fontSize(8).fillColor(darkText).text('www.vibrantick.in', 40, footerDividerY + 4, {
        width: 515,
        align: 'center',
      })
      doc.font('Helvetica').fontSize(6.5).fillColor(mutedText).text(
        'Cyber Security | Web Development | Digital Marketing | Cloud Mgt Services | Mobile Application',
        40,
        footerDividerY + 15,
        { width: 515, align: 'center' }
      )

      doc.end()
    } catch (err) {
      reject(err)
    }
  })
}

export interface CustomerReportPdfRow {
  companyName: string
  contactLine?: string | null
  currency: string
  invoiceCount: number
  paymentCount: number
  totalBilled: number
  totalPaid: number
  totalDue: number
  status: 'SETTLED' | 'PARTIAL' | 'DUE' | 'OVERDUE'
}

export interface CustomerReportPdfData {
  companyName: string
  generatedAt: string
  filterLabel: string
  summary: {
    totalCollected: number
    collectedThisMonth: number
    totalOutstanding: number
    overdueAmount: number
  }
  rows: CustomerReportPdfRow[]
}

export async function generateCustomerReportPdfBuffer(
  data: CustomerReportPdfData
): Promise<Buffer> {
  const PDFDocument = await loadPdfDocumentClass()

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 36,
        bufferPages: true,
        info: {
          Title: `Customer Report - ${data.generatedAt}`,
          Author: data.companyName || 'Vibrantick Infotech Solutions',
        },
      })

      const chunks: Buffer[] = []
      doc.on('data', (chunk: Buffer) => chunks.push(chunk))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', (err: Error) => reject(err))

      const pageLeft = 36
      const pageWidth = 523
      const primary = '#1d61e7'
      const dark = '#0f172a'
      const muted = '#64748b'
      const border = '#e2e8f0'
      const defaultCurr = getPdfCurrency('INR')

      // Header
      doc.font('Helvetica-Bold').fontSize(16).fillColor(dark).text('Customer Report', pageLeft, 36)
      doc.font('Helvetica').fontSize(8.5).fillColor(muted).text(
        `${data.companyName || 'Sales CRM'}  •  ${data.filterLabel}  •  ${data.rows.length} account(s)`,
        pageLeft,
        56
      )
      doc.font('Helvetica').fontSize(8.5).fillColor(muted).text(
        `Generated: ${data.generatedAt}`,
        pageLeft,
        42,
        { width: pageWidth, align: 'right' }
      )
      doc.moveTo(pageLeft, 72).lineTo(pageLeft + pageWidth, 72).strokeColor(primary).lineWidth(1.5).stroke()

      // 4 KPI Summary Cards
      const kpis = [
        { label: 'Total Collected', value: formatPdfAmount(data.summary.totalCollected, defaultCurr), color: '#047857' },
        { label: 'This Month', value: formatPdfAmount(data.summary.collectedThisMonth, defaultCurr), color: '#1d61e7' },
        { label: 'Pending Receivables', value: formatPdfAmount(data.summary.totalOutstanding, defaultCurr), color: '#b45309' },
        { label: 'Overdue Balance', value: formatPdfAmount(data.summary.overdueAmount, defaultCurr), color: '#be123c' },
      ]
      const cardGap = 8
      const cardW = (pageWidth - cardGap * 3) / 4
      const cardY = 82
      const cardH = 38

      kpis.forEach((k, idx) => {
        const cx = pageLeft + idx * (cardW + cardGap)
        doc.roundedRect(cx, cardY, cardW, cardH, 5).fillAndStroke('#f8fafc', border)
        doc.font('Helvetica-Bold').fontSize(7).fillColor(muted).text(k.label.toUpperCase(), cx + 8, cardY + 7, {
          width: cardW - 16,
          lineBreak: false,
        })
        doc.font('Helvetica-Bold').fontSize(10).fillColor(k.color).text(k.value, cx + 8, cardY + 19, {
          width: cardW - 16,
          lineBreak: false,
        })
      })

      // Table Columns (total = 523)
      const cols = [
        { label: '#', x: pageLeft, w: 22, align: 'left' as const },
        { label: 'Customer', x: pageLeft + 22, w: 155, align: 'left' as const },
        { label: 'Inv', x: pageLeft + 177, w: 30, align: 'right' as const },
        { label: 'Pay', x: pageLeft + 207, w: 30, align: 'right' as const },
        { label: 'Total Billed', x: pageLeft + 237, w: 78, align: 'right' as const },
        { label: 'Total Paid', x: pageLeft + 315, w: 78, align: 'right' as const },
        { label: 'Balance Due', x: pageLeft + 393, w: 78, align: 'right' as const },
        { label: 'Status', x: pageLeft + 471, w: 52, align: 'center' as const },
      ]

      const drawTableHeader = (yPos: number) => {
        doc.rect(pageLeft, yPos, pageWidth, 22).fill('#f1f5f9')
        doc.moveTo(pageLeft, yPos + 22).lineTo(pageLeft + pageWidth, yPos + 22).strokeColor('#cbd5e1').lineWidth(0.75).stroke()
        cols.forEach((c) => {
          doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475569').text(c.label.toUpperCase(), c.x + 4, yPos + 7, {
            width: c.w - 8,
            align: c.align,
            lineBreak: false,
          })
        })
        return yPos + 22
      }

      let curY = drawTableHeader(cardY + cardH + 14)

      if (data.rows.length === 0) {
        doc.font('Helvetica').fontSize(9.5).fillColor(muted).text('No customer accounts match the selected filter.', pageLeft, curY + 20, {
          width: pageWidth,
          align: 'center',
        })
      } else {
        data.rows.forEach((row, index) => {
          const contact = row.contactLine ? row.contactLine.trim() : ''
          const rowH = contact ? 30 : 22
          if (curY + rowH > 785) {
            doc.addPage()
            curY = drawTableHeader(36)
          }

          if (index % 2 === 1) {
            doc.rect(pageLeft, curY, pageWidth, rowH).fill('#f8fafc')
          }

          const rowCurr = getPdfCurrency(row.currency || 'INR')
          const statusLabel =
            row.status === 'SETTLED'
              ? 'Settled'
              : row.status === 'PARTIAL'
              ? 'Partial'
              : row.status === 'OVERDUE'
              ? 'Overdue'
              : 'Due'
          const statusColor =
            row.status === 'SETTLED'
              ? '#047857'
              : row.status === 'PARTIAL'
              ? '#1d4ed8'
              : row.status === 'OVERDUE'
              ? '#be123c'
              : '#b45309'

          doc.font('Helvetica').fontSize(8).fillColor(muted).text(String(index + 1), cols[0].x + 4, curY + 7, {
            width: cols[0].w - 8,
            align: 'left',
          })
          doc.font('Helvetica-Bold').fontSize(8.2).fillColor(dark).text(row.companyName, cols[1].x + 4, curY + 5, {
            width: cols[1].w - 8,
            ellipsis: true,
            lineBreak: false,
          })
          if (contact) {
            doc.font('Helvetica').fontSize(7).fillColor(muted).text(contact, cols[1].x + 4, curY + 16, {
              width: cols[1].w - 8,
              ellipsis: true,
              lineBreak: false,
            })
          }

          doc.font('Helvetica').fontSize(8).fillColor(dark).text(String(row.invoiceCount), cols[2].x + 4, curY + 7, {
            width: cols[2].w - 8,
            align: 'right',
          })
          doc.font('Helvetica').fontSize(8).fillColor(dark).text(String(row.paymentCount), cols[3].x + 4, curY + 7, {
            width: cols[3].w - 8,
            align: 'right',
          })
          doc.font('Helvetica').fontSize(8).fillColor(dark).text(formatPdfAmount(row.totalBilled, rowCurr), cols[4].x + 4, curY + 7, {
            width: cols[4].w - 8,
            align: 'right',
          })
          doc.font('Helvetica-Bold').fontSize(8).fillColor('#047857').text(formatPdfAmount(row.totalPaid, rowCurr), cols[5].x + 4, curY + 7, {
            width: cols[5].w - 8,
            align: 'right',
          })
          doc.font('Helvetica-Bold').fontSize(8).fillColor(row.totalDue > 0 ? statusColor : '#047857').text(
            row.totalDue <= 0 ? '-' : formatPdfAmount(row.totalDue, rowCurr),
            cols[6].x + 4,
            curY + 7,
            { width: cols[6].w - 8, align: 'right' }
          )
          doc.font('Helvetica-Bold').fontSize(7.5).fillColor(statusColor).text(statusLabel, cols[7].x + 4, curY + 7, {
            width: cols[7].w - 8,
            align: 'center',
          })

          doc.moveTo(pageLeft, curY + rowH).lineTo(pageLeft + pageWidth, curY + rowH).strokeColor(border).lineWidth(0.5).stroke()
          curY += rowH
        })
      }

      doc.end()
    } catch (err) {
      reject(err)
    }
  })
}

export interface GstSlabSummaryPdfRow {
  label: string
  invoiceCount: number
  taxableAmount: number
  cgst: number
  sgst: number
  igst: number
  totalTax: number
  collectedTax: number
  totalAmount: number
}

export interface GstInvoicePdfRow {
  invoiceNumber: string
  companyName: string
  issueDate: string
  taxModeLabel: string
  slabLabel: string
  taxableAmount: number
  cgst: number
  sgst: number
  igst: number
  totalTax: number
  collectedTax: number
  totalAmount: number
}

export interface GstReportPdfData {
  companyName: string
  generatedAt: string
  currency: string
  filterLabel: string
  summary: {
    taxableAmount: number
    totalTax: number
    cgst: number
    sgst: number
    igst: number
    collectedTax: number
    pendingTax: number
    totalAmount: number
    totalInvoiceCount: number
  }
  slabs: GstSlabSummaryPdfRow[]
  invoices: GstInvoicePdfRow[]
  invoiceTotals: {
    taxableAmount: number
    totalTax: number
    collectedTax: number
    totalAmount: number
  }
}

function formatShortPdfDate(dateStr?: string | null): string {
  if (!dateStr) return '-'
  const dt = new Date(dateStr)
  if (Number.isNaN(dt.getTime())) return String(dateStr).slice(0, 10)
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export async function generateGstReportPdfBuffer(data: GstReportPdfData): Promise<Buffer> {
  const PDFDocument = await loadPdfDocumentClass()

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 36,
        bufferPages: true,
        info: {
          Title: `Manage GST Report (${data.currency}) - ${data.generatedAt}`,
          Author: data.companyName || 'Vibrantick Infotech Solutions',
        },
      })

      const chunks: Buffer[] = []
      doc.on('data', (chunk: Buffer) => chunks.push(chunk))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', (err: Error) => reject(err))

      const pageLeft = 36
      const pageWidth = 523
      const primary = '#1d61e7'
      const dark = '#0f172a'
      const muted = '#64748b'
      const border = '#e2e8f0'
      const curr = getPdfCurrency(data.currency || 'INR')

      // Header
      doc.font('Helvetica-Bold').fontSize(16).fillColor(dark).text('Manage GST Report', pageLeft, 36)
      doc.font('Helvetica').fontSize(8.5).fillColor(muted).text(
        `${data.companyName || 'Sales CRM'}  •  Currency: ${data.currency}  •  ${data.filterLabel}`,
        pageLeft,
        56
      )
      doc.font('Helvetica').fontSize(8.5).fillColor(muted).text(
        `Generated: ${data.generatedAt}`,
        pageLeft,
        42,
        { width: pageWidth, align: 'right' }
      )
      doc.moveTo(pageLeft, 72).lineTo(pageLeft + pageWidth, 72).strokeColor(primary).lineWidth(1.5).stroke()

      // 4 KPI Cards
      const kpis = [
        { label: 'Taxable Value', value: formatPdfAmount(data.summary.taxableAmount, curr), color: '#1d61e7' },
        { label: 'Total Billed GST', value: formatPdfAmount(data.summary.totalTax, curr), color: '#4338ca' },
        { label: 'Collected GST', value: formatPdfAmount(data.summary.collectedTax, curr), color: '#047857' },
        { label: 'Pending GST', value: formatPdfAmount(data.summary.pendingTax, curr), color: '#b45309' },
      ]
      const cardGap = 8
      const cardW = (pageWidth - cardGap * 3) / 4
      const cardY = 82
      const cardH = 38

      kpis.forEach((k, idx) => {
        const cx = pageLeft + idx * (cardW + cardGap)
        doc.roundedRect(cx, cardY, cardW, cardH, 5).fillAndStroke('#f8fafc', border)
        doc.font('Helvetica-Bold').fontSize(7).fillColor(muted).text(k.label.toUpperCase(), cx + 8, cardY + 7, {
          width: cardW - 16,
          lineBreak: false,
        })
        doc.font('Helvetica-Bold').fontSize(10).fillColor(k.color).text(k.value, cx + 8, cardY + 19, {
          width: cardW - 16,
          lineBreak: false,
        })
      })

      // SECTION 1: GST Slab Summary
      let curY = cardY + cardH + 16
      doc.font('Helvetica-Bold').fontSize(10).fillColor(dark).text(`GST Slab Summary (${data.currency})`, pageLeft, curY)
      curY += 16

      const slabCols = [
        { label: 'GST Slab', x: pageLeft, w: 78, align: 'left' as const },
        { label: 'Inv', x: pageLeft + 78, w: 26, align: 'right' as const },
        { label: 'Taxable Value', x: pageLeft + 104, w: 70, align: 'right' as const },
        { label: 'CGST', x: pageLeft + 174, w: 55, align: 'right' as const },
        { label: 'SGST', x: pageLeft + 229, w: 55, align: 'right' as const },
        { label: 'IGST', x: pageLeft + 284, w: 55, align: 'right' as const },
        { label: 'Total GST', x: pageLeft + 339, w: 58, align: 'right' as const },
        { label: 'Collected', x: pageLeft + 397, w: 62, align: 'right' as const },
        { label: 'Incl. GST', x: pageLeft + 459, w: 64, align: 'right' as const },
      ]

      const drawHeaderRow = (
        cols: Array<{ label: string; x: number; w: number; align: 'left' | 'right' | 'center' }>,
        yPos: number
      ) => {
        doc.rect(pageLeft, yPos, pageWidth, 20).fill('#f1f5f9')
        doc.moveTo(pageLeft, yPos + 20).lineTo(pageLeft + pageWidth, yPos + 20).strokeColor('#cbd5e1').lineWidth(0.75).stroke()
        cols.forEach((c) => {
          doc.font('Helvetica-Bold').fontSize(7).fillColor('#475569').text(c.label.toUpperCase(), c.x + 3, yPos + 6.5, {
            width: c.w - 6,
            align: c.align,
            lineBreak: false,
          })
        })
        return yPos + 20
      }

      curY = drawHeaderRow(slabCols, curY)

      data.slabs.forEach((s, idx) => {
        if (curY + 20 > 785) {
          doc.addPage()
          curY = drawHeaderRow(slabCols, 36)
        }
        if (idx % 2 === 1) {
          doc.rect(pageLeft, curY, pageWidth, 20).fill('#f8fafc')
        }
        const vals = [
          s.label,
          String(s.invoiceCount),
          formatPdfAmount(s.taxableAmount, curr),
          formatPdfAmount(s.cgst, curr),
          formatPdfAmount(s.sgst, curr),
          formatPdfAmount(s.igst, curr),
          formatPdfAmount(s.totalTax, curr),
          formatPdfAmount(s.collectedTax, curr),
          formatPdfAmount(s.totalAmount, curr),
        ]
        slabCols.forEach((c, cIdx) => {
          const font = cIdx === 0 || cIdx === 6 || cIdx === 8 ? 'Helvetica-Bold' : 'Helvetica'
          const color = cIdx === 7 ? '#047857' : cIdx === 0 ? primary : dark
          doc.font(font).fontSize(7.5).fillColor(color).text(vals[cIdx], c.x + 3, curY + 6.5, {
            width: c.w - 6,
            align: c.align,
            lineBreak: false,
          })
        })
        doc.moveTo(pageLeft, curY + 20).lineTo(pageLeft + pageWidth, curY + 20).strokeColor(border).lineWidth(0.5).stroke()
        curY += 20
      })

      // Slab Total Row
      if (curY + 22 > 785) {
        doc.addPage()
        curY = 36
      }
      doc.rect(pageLeft, curY, pageWidth, 22).fill('#f1f5f9')
      const slabTotals = [
        'Total',
        String(data.summary.totalInvoiceCount),
        formatPdfAmount(data.summary.taxableAmount, curr),
        formatPdfAmount(data.summary.cgst, curr),
        formatPdfAmount(data.summary.sgst, curr),
        formatPdfAmount(data.summary.igst, curr),
        formatPdfAmount(data.summary.totalTax, curr),
        formatPdfAmount(data.summary.collectedTax, curr),
        formatPdfAmount(data.summary.totalAmount, curr),
      ]
      slabCols.forEach((c, cIdx) => {
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(cIdx === 7 ? '#047857' : dark).text(slabTotals[cIdx], c.x + 3, curY + 7, {
          width: c.w - 6,
          align: c.align,
          lineBreak: false,
        })
      })
      curY += 34

      // SECTION 2: Invoice-Wise GST
      if (curY + 60 > 785) {
        doc.addPage()
        curY = 36
      }
      doc.font('Helvetica-Bold').fontSize(10).fillColor(dark).text(
        `Invoice-Wise GST (${data.invoices.length} invoice${data.invoices.length !== 1 ? 's' : ''})`,
        pageLeft,
        curY
      )
      curY += 16

      const invCols = [
        { label: 'Invoice & Date', x: pageLeft, w: 105, align: 'left' as const },
        { label: 'Client', x: pageLeft + 105, w: 128, align: 'left' as const },
        { label: 'Slab & Mode', x: pageLeft + 233, w: 66, align: 'left' as const },
        { label: 'Taxable Value', x: pageLeft + 299, w: 68, align: 'right' as const },
        { label: 'GST Tax', x: pageLeft + 367, w: 52, align: 'right' as const },
        { label: 'Collected', x: pageLeft + 419, w: 52, align: 'right' as const },
        { label: 'Total', x: pageLeft + 471, w: 52, align: 'right' as const },
      ]

      curY = drawHeaderRow(invCols, curY)

      if (data.invoices.length === 0) {
        doc.font('Helvetica').fontSize(9).fillColor(muted).text('No invoices match the selected GST filter.', pageLeft, curY + 18, {
          width: pageWidth,
          align: 'center',
        })
      } else {
        data.invoices.forEach((inv, idx) => {
          const rowH = 26
          if (curY + rowH > 785) {
            doc.addPage()
            curY = drawHeaderRow(invCols, 36)
          }
          if (idx % 2 === 1) {
            doc.rect(pageLeft, curY, pageWidth, rowH).fill('#f8fafc')
          }

          doc.font('Helvetica-Bold').fontSize(7.8).fillColor(primary).text(inv.invoiceNumber, invCols[0].x + 3, curY + 4.5, {
            width: invCols[0].w - 6,
            ellipsis: true,
            lineBreak: false,
          })
          doc.font('Helvetica').fontSize(6.8).fillColor(muted).text(formatShortPdfDate(inv.issueDate), invCols[0].x + 3, curY + 14.5, {
            width: invCols[0].w - 6,
            lineBreak: false,
          })

          doc.font('Helvetica-Bold').fontSize(7.8).fillColor(dark).text(inv.companyName, invCols[1].x + 3, curY + 9, {
            width: invCols[1].w - 6,
            ellipsis: true,
            lineBreak: false,
          })

          doc.font('Helvetica-Bold').fontSize(7.3).fillColor(dark).text(inv.slabLabel || '-', invCols[2].x + 3, curY + 4.5, {
            width: invCols[2].w - 6,
            ellipsis: true,
            lineBreak: false,
          })
          doc.font('Helvetica').fontSize(6.6).fillColor(muted).text(inv.taxModeLabel, invCols[2].x + 3, curY + 14.5, {
            width: invCols[2].w - 6,
            ellipsis: true,
            lineBreak: false,
          })

          doc.font('Helvetica').fontSize(7.5).fillColor(dark).text(formatPdfAmount(inv.taxableAmount, curr), invCols[3].x + 3, curY + 9, {
            width: invCols[3].w - 6,
            align: 'right',
            lineBreak: false,
          })
          doc.font('Helvetica-Bold').fontSize(7.5).fillColor(dark).text(formatPdfAmount(inv.totalTax, curr), invCols[4].x + 3, curY + 9, {
            width: invCols[4].w - 6,
            align: 'right',
            lineBreak: false,
          })
          doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#047857').text(
            inv.collectedTax > 0 ? formatPdfAmount(inv.collectedTax, curr) : '-',
            invCols[5].x + 3,
            curY + 9,
            { width: invCols[5].w - 6, align: 'right', lineBreak: false }
          )
          doc.font('Helvetica-Bold').fontSize(7.5).fillColor(dark).text(formatPdfAmount(inv.totalAmount, curr), invCols[6].x + 3, curY + 9, {
            width: invCols[6].w - 6,
            align: 'right',
            lineBreak: false,
          })

          doc.moveTo(pageLeft, curY + rowH).lineTo(pageLeft + pageWidth, curY + rowH).strokeColor(border).lineWidth(0.5).stroke()
          curY += rowH
        })

        if (curY + 22 > 785) {
          doc.addPage()
          curY = 36
        }
        doc.rect(pageLeft, curY, pageWidth, 22).fill('#f1f5f9')
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(dark).text(`Total (${data.invoices.length})`, invCols[0].x + 3, curY + 7, {
          width: invCols[0].w - 6,
          lineBreak: false,
        })
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(dark).text(formatPdfAmount(data.invoiceTotals.taxableAmount, curr), invCols[3].x + 3, curY + 7, {
          width: invCols[3].w - 6,
          align: 'right',
          lineBreak: false,
        })
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(dark).text(formatPdfAmount(data.invoiceTotals.totalTax, curr), invCols[4].x + 3, curY + 7, {
          width: invCols[4].w - 6,
          align: 'right',
          lineBreak: false,
        })
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#047857').text(formatPdfAmount(data.invoiceTotals.collectedTax, curr), invCols[5].x + 3, curY + 7, {
          width: invCols[5].w - 6,
          align: 'right',
          lineBreak: false,
        })
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor(dark).text(formatPdfAmount(data.invoiceTotals.totalAmount, curr), invCols[6].x + 3, curY + 7, {
          width: invCols[6].w - 6,
          align: 'right',
          lineBreak: false,
        })
      }

      doc.end()
    } catch (err) {
      reject(err)
    }
  })
}
