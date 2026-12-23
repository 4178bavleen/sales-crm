import { prisma } from '../../config/database.js'
import { getRequestIp, getRequestContext } from '../../common/context/request-context.js'

export class AuditLogServiceError extends Error {
  statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'AuditLogServiceError'
    this.statusCode = statusCode
  }
}

export type CreateAuditLogInput = {
  actorId?: number | null
  action: string
  entityType: string
  entityId: number
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  ipAddress?: string | null
}

export async function logAudit(input: CreateAuditLogInput) {
  try {
    const ctx = getRequestContext()
    const resolvedIp = input.ipAddress ?? getRequestIp() ?? null
    const resolvedActorId = input.actorId ?? ctx?.actorId ?? null

    return await prisma.auditLog.create({
      data: {
        actorId: resolvedActorId,
        action: input.action.trim(),
        entityType: input.entityType.trim().toUpperCase(),
        entityId: input.entityId,
        before: (input.before as any) ?? undefined,
        after: (input.after as any) ?? undefined,
        ipAddress: resolvedIp,
      },
    })
  } catch (error) {
    console.error('Failed to write audit log:', error)
    return null
  }
}

export async function listAuditLogs(query: {
  entityType?: string
  entityId?: number
  actorId?: number
  action?: string
  page?: number
  limit?: number
}) {
  const page = Math.max(1, query.page || 1)
  const limit = Math.min(100, Math.max(1, query.limit || 20))
  const skip = (page - 1) * limit

  const where: any = {}
  if (query.entityType && query.entityType.toUpperCase() !== 'ALL') {
    const et = query.entityType.trim().toUpperCase()
    if (et === 'FOLLOWUP' || et === 'ACTIVITY') {
      where.entityType = { in: ['ACTIVITY', 'FOLLOWUP'] }
    } else if (et === 'USER') {
      where.entityType = { in: ['USER', 'AUTH'] }
    } else if (et === 'DEAL') {
      where.entityType = { in: ['DEAL', 'Deal'] }
    } else if (et === 'INVOICE') {
      where.entityType = { in: ['INVOICE', 'INVOICESETTING'] }
    } else if (et === 'PROPOSAL') {
      where.entityType = { in: ['PROPOSAL'] }
    } else if (et === 'EXPENSE' || et === 'FINANCIAL_TRANSACTION') {
      where.entityType = { in: ['FINANCIAL_TRANSACTION', 'EXPENSE'] }
    } else if (et === 'SETTINGS') {
      where.entityType = {
        in: [
          'INVOICESETTING',
          'WHATSAPP_SETTING',
          'EMAIL_SETTING',
          'FACEBOOK_SETTING',
          'SECURITY_SETTING',
        ],
      }
    } else {
      where.entityType = {
        equals: query.entityType.trim(),
        mode: 'insensitive',
      }
    }
  }
  if (query.entityId) {
    where.entityId = query.entityId
  }
  if (query.actorId) {
    where.actorId = query.actorId
  }
  if (query.action) {
    const term = query.action.trim()
    if (term.toUpperCase() === 'CALL') {
      where.OR = [
        { action: { contains: term, mode: 'insensitive' } },
        { entityType: { in: ['ACTIVITY', 'FOLLOWUP'] } },
      ]
    } else {
      where.action = {
        contains: term,
        mode: 'insensitive',
      }
    }
  }

  const [total, logs, entityGroups, allCount] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.groupBy({
      by: ['entityType'],
      _count: { _all: true },
    }),
    prisma.auditLog.count(),
  ])

  const countsByType: Record<string, number> = {}
  for (const g of entityGroups) {
    countsByType[g.entityType.toUpperCase()] = g._count._all
  }

  // Convert BigInt id to string for JSON serialization
  const items = logs.map((log) => ({
    id: log.id.toString(),
    actorId: log.actorId,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    before: log.before,
    after: log.after,
    ipAddress: log.ipAddress,
    createdAt: log.createdAt.toISOString(),
    actor: log.actor,
  }))

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    stats: {
      total: allCount,
      leads: countsByType['LEAD'] || 0,
      deals: (countsByType['DEAL'] || 0) + (countsByType['Deal'] || 0),
      customers: countsByType['CUSTOMER'] || 0,
      users: (countsByType['USER'] || 0) + (countsByType['AUTH'] || 0),
      invoices: (countsByType['INVOICE'] || 0) + (countsByType['INVOICESETTING'] || 0),
      proposals: countsByType['PROPOSAL'] || 0,
      expenses: (countsByType['FINANCIAL_TRANSACTION'] || 0) + (countsByType['EXPENSE'] || 0),
    },
  }
}
