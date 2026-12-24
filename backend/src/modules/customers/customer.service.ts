import { prisma } from '../../config/database.js'
import { logAudit } from '../audit/audit.service.js'
import type {
  CreateCustomerInput,
  ListCustomersInput,
  UpdateCustomerInput,
} from './customer.validation.js'

export class CustomerServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400,
  ) {
    super(message)
    this.name = 'CustomerServiceError'
  }
}

const customerInclude = {
  company: {
    select: {
      id: true,
      name: true,
      industry: true,
      website: true,
      email: true,
      phone: true,
      gstin: true,
      panNumber: true,
      address: true,
      city: true,
      state: true,
      country: true,
    },
  },
  primaryContact: {
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      jobTitle: true,
    },
  },
  owner: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  deals: {
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      estimatedValue: true,
      status: true,
    },
  },
} as const

function normalizeEmail(email?: string | null) {
  return email?.trim().toLowerCase() || null
}

function normalizePhone(phone?: string | null) {
  return phone ? phone.replace(/\D/g, '') || null : null
}

function normalizeUpper(value?: string | null) {
  return value?.trim().toUpperCase() || null
}

function formatCustomer(c: any) {
  const deals = c.deals || []
  const dealCount = deals.length
  const pipelineValue = deals.reduce((acc: number, d: any) => {
    return acc + (Number(d.estimatedValue) || 0)
  }, 0)

  const phone = c.primaryContact?.phone || c.company?.phone || ''
  const email = c.primaryContact?.email || c.company?.email || ''
  const gstin = c.company?.gstin || ''
  const panNumber = c.company?.panNumber || ''

  return {
    id: c.id,
    companyId: c.companyId,
    primaryContactId: c.primaryContactId,
    ownerId: c.ownerId,
    company: c.company?.name || '—',
    industry: c.company?.industry || 'Other',
    primaryContact: c.primaryContact?.fullName || '—',
    phone,
    email,
    gstin,
    panNumber,
    owner: c.owner?.name || 'Unassigned',
    notes: c.notes || '',
    dealCount,
    pipelineValue,
    convertedAt: c.convertedAt ? c.convertedAt.toISOString() : c.createdAt.toISOString(),
    createdAt: c.createdAt ? c.createdAt.toISOString() : '',
    updatedAt: c.updatedAt ? c.updatedAt.toISOString() : '',
    companyDetails: c.company,
    contactDetails: c.primaryContact,
    ownerDetails: c.owner,
  }
}

async function resolveCompany(
  companyId?: number | null,
  companyName?: string | null,
): Promise<number | null | undefined> {
  if (companyName !== undefined) {
    const trimmed = companyName?.trim()
    if (!trimmed || trimmed === '—' || trimmed === '-') {
      return null
    }

    if (companyId) {
      const existingById = await prisma.company.findFirst({
        where: { id: companyId, deletedAt: null },
      })
      if (
        existingById &&
        existingById.name.toLowerCase() === trimmed.toLowerCase()
      ) {
        return existingById.id
      }
    }

    const norm = trimmed.toLowerCase()
    const foundByName = await prisma.company.findFirst({
      where: {
        OR: [
          { name: { equals: trimmed, mode: 'insensitive' } },
          { normalizedName: norm },
        ],
        deletedAt: null,
      },
    })
    if (foundByName) {
      return foundByName.id
    }

    const created = await prisma.company.create({
      data: {
        name: trimmed,
        normalizedName: norm,
        industry: 'Other',
      },
    })
    return created.id
  }

  if (companyId !== undefined) {
    if (companyId === null) return null
    const comp = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
    })
    if (!comp) throw new CustomerServiceError('Company not found', 400)
    return comp.id
  }

  return undefined
}

function buildContactUpdateData(contactDetails?: {
  email?: string | null
  phone?: string | null
}) {
  const data: {
    email?: string | null
    normalizedEmail?: string | null
    phone?: string | null
    normalizedPhone?: string | null
  } = {}

  if (contactDetails?.email !== undefined) {
    const email = normalizeEmail(contactDetails.email)
    data.email = email
    data.normalizedEmail = email
  }

  if (contactDetails?.phone !== undefined) {
    const phone = contactDetails.phone?.trim() || null
    data.phone = phone
    data.normalizedPhone = normalizePhone(phone)
  }

  return data
}

function buildCompanyUpdateData(input: {
  email?: string | null
  phone?: string | null
  industry?: string | null
  gstin?: string | null
  panNumber?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
}) {
  const data: Record<string, string | null> = {}

  if (input.email !== undefined) data.email = normalizeEmail(input.email)
  if (input.phone !== undefined) data.phone = input.phone?.trim() || null
  if (input.industry !== undefined) data.industry = input.industry?.trim() || null
  if (input.gstin !== undefined) data.gstin = normalizeUpper(input.gstin)
  if (input.panNumber !== undefined) data.panNumber = normalizeUpper(input.panNumber)
  if (input.address !== undefined) data.address = input.address?.trim() || null
  if (input.city !== undefined) data.city = input.city?.trim() || null
  if (input.state !== undefined) data.state = input.state?.trim() || null
  if (input.country !== undefined) data.country = input.country?.trim() || null

  return data
}

async function resolvePrimaryContact(
  primaryContactId?: number | null,
  primaryContactName?: string | null,
  companyId?: number | null,
  contactDetails?: { email?: string | null; phone?: string | null },
): Promise<number | null | undefined> {
  const contactData = buildContactUpdateData(contactDetails)
  const hasContactUpdates = Object.keys(contactData).length > 0

  if (primaryContactName !== undefined) {
    const trimmed = primaryContactName?.trim()
    if (!trimmed || trimmed === '—' || trimmed === '-') {
      return null
    }

    if (primaryContactId) {
      const existingById = await prisma.contact.findFirst({
        where: { id: primaryContactId, deletedAt: null },
      })
      if (
        existingById &&
        existingById.fullName.toLowerCase() === trimmed.toLowerCase()
      ) {
        if (hasContactUpdates) {
          await prisma.contact.update({
            where: { id: existingById.id },
            data: contactData,
          })
        }
        return existingById.id
      }
    }

    const foundByName = await prisma.contact.findFirst({
      where: {
        fullName: { equals: trimmed, mode: 'insensitive' },
        deletedAt: null,
        ...(companyId ? { companyId } : {}),
      },
    })
    if (foundByName) {
      if (hasContactUpdates) {
        await prisma.contact.update({
          where: { id: foundByName.id },
          data: contactData,
        })
      }
      return foundByName.id
    }

    const created = await prisma.contact.create({
      data: {
        fullName: trimmed,
        companyId: companyId ?? null,
        ...contactData,
      },
    })
    return created.id
  }

  if (primaryContactId !== undefined) {
    if (primaryContactId === null) return null
    const contact = await prisma.contact.findFirst({
      where: { id: primaryContactId, deletedAt: null },
    })
    if (!contact) throw new CustomerServiceError('Primary contact not found', 400)
    if (hasContactUpdates) {
      await prisma.contact.update({
        where: { id: contact.id },
        data: contactData,
      })
    }
    return contact.id
  }

  return undefined
}

export async function createCustomer(input: CreateCustomerInput) {
  const companyId = await resolveCompany(input.companyId, input.companyName)

  const companyUpdateData = buildCompanyUpdateData(input)
  if (companyId && Object.keys(companyUpdateData).length > 0) {
    await prisma.company.update({
      where: { id: companyId },
      data: companyUpdateData,
    }).catch(() => null)
  }

  const primaryContactId = await resolvePrimaryContact(
    input.primaryContactId,
    input.primaryContactName,
    companyId ?? null,
    { email: input.email, phone: input.phone },
  )

  if (input.ownerId) {
    const owner = await prisma.user.findFirst({
      where: { id: input.ownerId, deletedAt: null, isActive: true },
    })
    if (!owner) throw new CustomerServiceError('Owner not found or inactive', 400)
  }

  const created = await prisma.customer.create({
    data: {
      companyId: companyId ?? null,
      primaryContactId: primaryContactId ?? null,
      ownerId: input.ownerId ?? null,
      convertedAt: input.convertedAt ?? new Date(),
      notes: input.notes ?? null,
    },
    include: customerInclude,
  })

  void logAudit({
    action: 'CREATE',
    entityType: 'CUSTOMER',
    entityId: created.id,
    after: {
      companyId: created.companyId,
      primaryContactId: created.primaryContactId,
      ownerId: created.ownerId,
      industry: created.company?.industry ?? null,
      gstin: created.company?.gstin ?? null,
      panNumber: created.company?.panNumber ?? null,
      country: created.company?.country ?? null,
      phone: created.primaryContact?.phone ?? created.company?.phone ?? null,
      email: created.primaryContact?.email ?? created.company?.email ?? null,
    },
  })

  return formatCustomer(created)
}

export async function listCustomers(input: ListCustomersInput) {
  const { page, limit, search, industry, ownerId, createdFrom, createdTo } = input

  const where: any = {
    deletedAt: null,
  }

  if (ownerId) {
    where.ownerId = ownerId
  }

  if (createdFrom || createdTo) {
    where.convertedAt = {}
    if (createdFrom) where.convertedAt.gte = createdFrom
    if (createdTo) where.convertedAt.lte = createdTo
  }

  if (industry) {
    where.company = {
      ...where.company,
      industry: { equals: industry, mode: 'insensitive' },
    }
  }

  if (search && search.trim()) {
    const term = search.trim()
    where.OR = [
      { company: { name: { contains: term, mode: 'insensitive' } } },
      { company: { industry: { contains: term, mode: 'insensitive' } } },
      { company: { gstin: { contains: term, mode: 'insensitive' } } },
      { company: { panNumber: { contains: term, mode: 'insensitive' } } },
      { company: { phone: { contains: term, mode: 'insensitive' } } },
      { company: { email: { contains: term, mode: 'insensitive' } } },
      { company: { address: { contains: term, mode: 'insensitive' } } },
      { company: { city: { contains: term, mode: 'insensitive' } } },
      { company: { state: { contains: term, mode: 'insensitive' } } },
      { company: { country: { contains: term, mode: 'insensitive' } } },
      { primaryContact: { fullName: { contains: term, mode: 'insensitive' } } },
      { primaryContact: { email: { contains: term, mode: 'insensitive' } } },
      { primaryContact: { phone: { contains: term, mode: 'insensitive' } } },
      { owner: { name: { contains: term, mode: 'insensitive' } } },
      { notes: { contains: term, mode: 'insensitive' } },
    ]
  }

  const [total, items] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      include: customerInclude,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { convertedAt: 'desc' },
    }),
  ])

  return {
    customers: items.map(formatCustomer),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function getCustomerById(id: number) {
  const customer = await prisma.customer.findFirst({
    where: { id, deletedAt: null },
    include: customerInclude,
  })

  if (!customer) throw new CustomerServiceError('Customer not found', 404)
  return formatCustomer(customer)
}

export async function updateCustomer(id: number, input: UpdateCustomerInput) {
  const existing = await getCustomerById(id)

  const resolvedCompanyId = await resolveCompany(input.companyId, input.companyName)
  const targetCompanyId = resolvedCompanyId !== undefined ? resolvedCompanyId : existing.companyId

  const resolvedContactId = await resolvePrimaryContact(
    input.primaryContactId,
    input.primaryContactName,
    targetCompanyId ?? null,
    { email: input.email, phone: input.phone },
  )

  if (
    resolvedContactId === undefined &&
    existing.primaryContactId &&
    (input.email !== undefined || input.phone !== undefined)
  ) {
    const contactData = buildContactUpdateData({ email: input.email, phone: input.phone })
    if (Object.keys(contactData).length > 0) {
      await prisma.contact.update({
        where: { id: existing.primaryContactId },
        data: contactData,
      }).catch(() => null)
    }
  }

  if (input.ownerId !== undefined && input.ownerId !== null) {
    const owner = await prisma.user.findFirst({
      where: { id: input.ownerId, deletedAt: null, isActive: true },
    })
    if (!owner) throw new CustomerServiceError('Owner not found or inactive', 400)
  }

  const updateData: any = {}
  if (resolvedCompanyId !== undefined) {
    updateData.companyId = resolvedCompanyId
  }
  if (resolvedContactId !== undefined) {
    updateData.primaryContactId = resolvedContactId
  }
  if (input.ownerId !== undefined) {
    updateData.ownerId = input.ownerId
  }
  if (input.convertedAt !== undefined) {
    updateData.convertedAt = input.convertedAt
  }
  if (input.notes !== undefined) {
    updateData.notes = input.notes
  }

  const companyUpdateData = buildCompanyUpdateData(input)
  if (targetCompanyId && Object.keys(companyUpdateData).length > 0) {
    await prisma.company.update({
      where: { id: targetCompanyId },
      data: companyUpdateData,
    }).catch(() => null)
  }

  const updated = await prisma.customer.update({
    where: { id },
    data: updateData,
    include: customerInclude,
  })

  void logAudit({
    action: 'UPDATE',
    entityType: 'CUSTOMER',
    entityId: id,
    after: {
      ...updateData,
      ...companyUpdateData,
    },
  })

  return formatCustomer(updated)
}

export async function deleteCustomer(id: number) {
  await getCustomerById(id)

  void logAudit({
    action: 'DELETE',
    entityType: 'CUSTOMER',
    entityId: id,
  })

  await prisma.customer.update({
    where: { id },
    data: { deletedAt: new Date() },
  })

  return { success: true }
}

export async function getCustomerOptions() {
  const [companies, contacts, users] = await Promise.all([
    prisma.company.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        industry: true,
        email: true,
        phone: true,
        gstin: true,
        panNumber: true,
        address: true,
        city: true,
        state: true,
        country: true,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.contact.findMany({
      where: { deletedAt: null },
      select: { id: true, fullName: true, email: true, phone: true, companyId: true },
      orderBy: { fullName: 'asc' },
    }),
    prisma.user.findMany({
      where: { deletedAt: null, isActive: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
  ])

  return {
    companies,
    contacts,
    users,
  }
}
