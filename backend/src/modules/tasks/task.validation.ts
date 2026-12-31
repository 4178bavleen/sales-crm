import type { Priority, TaskStatus } from '../../generated/prisma/client.js'

const priorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']
const statuses: TaskStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
]

export class TaskValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TaskValidationError'
  }
}

export function parseId(value: unknown, field = 'id'): number {
  const id = Number(value)

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new TaskValidationError(`${field} must be a positive integer`)
  }

  return id
}

export function parseTaskInput(
  body: Record<string, unknown>,
  partial = false,
) {
  const data: Record<string, unknown> = {}

  if (!partial || 'title' in body) {
    if (typeof body.title !== 'string' || !body.title.trim()) {
      throw new TaskValidationError('title is required')
    }

    data.title = body.title.trim()
  }

  if ('description' in body) {
    if (body.description !== null && typeof body.description !== 'string') {
      throw new TaskValidationError('description must be a string or null')
    }

    data.description =
      typeof body.description === 'string'
        ? body.description.trim() || null
        : null
  }

  if (!partial || 'dueAt' in body) {
    if (typeof body.dueAt !== 'string' && !(body.dueAt instanceof Date)) {
      throw new TaskValidationError('dueAt is required')
    }

    const dueAt = new Date(body.dueAt as string | Date)

    if (Number.isNaN(dueAt.getTime())) {
      throw new TaskValidationError('dueAt must be a valid date')
    }

    data.dueAt = dueAt
  }

  if ('rescheduleNote' in body && typeof body.rescheduleNote === 'string') {
    data.rescheduleNote = body.rescheduleNote.trim() || null
  }

  if ('priority' in body) {
    if (!priorities.includes(body.priority as Priority)) {
      throw new TaskValidationError(
        'priority must be LOW, MEDIUM, HIGH, or URGENT',
      )
    }

    data.priority = body.priority
  }

  if ('status' in body) {
    data.status = parseTaskStatus(body.status)
  }

  if ('assignedToId' in body) {
    data.assignedToId = parseId(body.assignedToId, 'assignedToId')
  } else if (!partial) {
    throw new TaskValidationError('assignedToId is required')
  }

  const linkedRecords = [
    'leadId',
    'dealId',
    'customerId',
    'companyId',
  ]

  const activeLinks = linkedRecords.filter(
    (field) => body[field] !== undefined && body[field] !== null && body[field] !== '',
  )

  if (activeLinks.length > 1) {
    throw new TaskValidationError(
      'Provide at most one of leadId, dealId, customerId, or companyId',
    )
  }
  for (const field of linkedRecords) {
    if (field in body) {
      const value = body[field]

      data[field] =
        value === null || value === ''
          ? null
          : parseId(value, field)
    }
  }

  if ('meetingId' in body) {
    const value = body.meetingId
    data.meetingId =
      value === null || value === ''
        ? null
        : parseId(value, 'meetingId')
  }

  return data
}

export function parseTaskStatus(value: unknown): TaskStatus {
  if (!statuses.includes(value as TaskStatus)) {
    throw new TaskValidationError(
      'status must be OPEN, IN_PROGRESS, COMPLETED, or CANCELLED',
    )
  }

  return value as TaskStatus
}

export type TaskProgressPeriod = '7d' | '30d' | '90d' | 'all'

export function parseTaskProgressQuery(query: Record<string, unknown>) {
  let period: TaskProgressPeriod = 'all'
  if (query.period !== undefined && query.period !== '') {
    const raw = String(query.period)
    if (!['7d', '30d', '90d', 'all'].includes(raw)) {
      throw new TaskValidationError('period must be 7d, 30d, 90d, or all')
    }
    period = raw as TaskProgressPeriod
  }

  let priority: Priority | undefined
  if (query.priority !== undefined && query.priority !== '') {
    const raw = String(query.priority).toUpperCase()
    if (!priorities.includes(raw as Priority)) {
      throw new TaskValidationError('priority must be LOW, MEDIUM, HIGH, or URGENT')
    }
    priority = raw as Priority
  }

  const assignedToId =
    query.assignedToId !== undefined && query.assignedToId !== ''
      ? parseId(query.assignedToId, 'assignedToId')
      : undefined

  const departmentId =
    query.departmentId !== undefined && query.departmentId !== ''
      ? parseId(query.departmentId, 'departmentId')
      : undefined

  return {
    period,
    priority,
    assignedToId,
    departmentId,
  }
}

