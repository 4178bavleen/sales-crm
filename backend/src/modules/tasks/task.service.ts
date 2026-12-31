import { prisma } from '../../config/database.js'
import { Priority, Prisma, TaskStatus } from '../../generated/prisma/client.js'
import { createInAppNotification } from '../notifications/notification.service.js'
import { logAudit } from '../audit/audit.service.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import type { TaskProgressPeriod } from './task.validation.js'

type TaskInput = Record<string, unknown>

export class TaskServiceError extends Error {
    statusCode: number

    constructor(message: string, statusCode = 400) {
        super(message)
        this.name = 'TaskServiceError'
        this.statusCode = statusCode
    }
}

const taskListInclude = {
    assignedTo: {
        select: {
            id: true,
            name: true,
            email: true,
            employeeProfile: {
                select: { avatarPath: true, designationTitle: true },
            },
        },
    },
    createdBy: {
        select: {
            id: true,
            name: true,
            email: true,
            employeeProfile: {
                select: { avatarPath: true },
            },
        },
    },
    completedBy: {
        select: {
            id: true,
            name: true,
            employeeProfile: {
                select: { avatarPath: true },
            },
        },
    },
    lead: {
        select: { id: true, contactName: true, companyName: true },
    },
    deal: {
        select: { id: true, name: true },
    },
    customer: {
        select: {
            id: true,
            companyId: true,
            primaryContactId: true,
            ownerId: true,
        },
    },
    company: {
        select: { id: true, name: true },
    },
    meeting: {
        select: { id: true, title: true, startsAt: true },
    },
    cancelReason: {
        select: { id: true, name: true },
    },
} as const

const taskInclude = {
    ...taskListInclude,
    rescheduleHistory: {
        orderBy: { createdAt: 'desc' },
        take: 10,
    },
    activities: {
        include: {
            performedBy: {
                select: {
                    id: true,
                    name: true,
                    employeeProfile: { select: { avatarPath: true } },
                },
            },
        },
        orderBy: { occurredAt: 'desc' },
        take: 10,
    },
} as const

async function validateReferences(data: TaskInput) {
    if (data.assignedToId !== undefined) {
        const user = await prisma.user.findFirst({
            where: {
                id: data.assignedToId as number,
                isActive: true,
                deletedAt: null,
            },
            select: { id: true },
        })

        if (!user) {
            throw new TaskServiceError('Assigned user was not found or is inactive', 400)
        }
    }

    const checks = [
        ['leadId', () => prisma.lead.findFirst({
            where: { id: data.leadId as number, deletedAt: null },
            select: { id: true },
        })],
        ['dealId', () => prisma.deal.findUnique({
            where: { id: data.dealId as number },
            select: { id: true },
        })],
        ['customerId', () => prisma.customer.findUnique({
            where: { id: data.customerId as number },
            select: { id: true },
        })],
        ['companyId', () => prisma.company.findFirst({
            where: { id: data.companyId as number, deletedAt: null },
            select: { id: true },
        })],
        ['meetingId', () => prisma.meeting.findUnique({
            where: { id: data.meetingId as number },
            select: { id: true },
        })],
    ] as const

    for (const [field, check] of checks) {
        if (data[field] === undefined || data[field] === null) continue

        const record = await check()

        if (!record) {
            throw new TaskServiceError(`${field} references a record that does not exist`, 400)
        }
    }
}


export async function createTask(data: TaskInput, actorId: number) {
    await validateReferences(data)

    const links = ['leadId', 'dealId', 'customerId', 'companyId'].filter(
        (key) => data[key] !== undefined && data[key] !== null,
    )

    if (links.length > 1) {
        throw new TaskServiceError(
            'A task can be linked to at most one lead, deal, customer, or company',
        )
    }

    const task = await prisma.task.create({
        data: {
            title: data.title as string,
            description: (data.description as string | null | undefined) ?? null,
            assignedToId: data.assignedToId as number,
            createdById: actorId,
            dueAt: data.dueAt as Date,
            priority: (data.priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT') ?? 'MEDIUM',
            status: (data.status as TaskStatus) ?? 'OPEN',
            leadId: (data.leadId as number | null | undefined) ?? null,
            dealId: (data.dealId as number | null | undefined) ?? null,
            customerId: (data.customerId as number | null | undefined) ?? null,
            companyId: (data.companyId as number | null | undefined) ?? null,
            meetingId: (data.meetingId as number | null | undefined) ?? null,
        },
        include: taskInclude,
    })

    // Notify the assignee after the task has been created.
    if (task.assignedToId !== actorId) {
        try {
            await createInAppNotification({
                userId: task.assignedToId,
                type: 'TASK_ASSIGNED',
                title: 'New task assigned',
                body: `You have been assigned a task: ${task.title}`,
                entityType: 'task',
                entityId: task.id,
            })
        } catch (error) {
            // Do not report task creation as failed if notification creation fails.
            console.error('Failed to create task assignment notification:', error)
        }
    }

    void logAudit({
        actorId,
        action: 'CREATE',
        entityType: 'TASK',
        entityId: task.id,
        after: {
            title: task.title,
            priority: task.priority,
            status: task.status,
            dueAt: task.dueAt?.toISOString(),
            assignedToId: task.assignedToId,
        },
    })

    return task
}


export async function listTasks(query: {
    page?: number
    limit?: number
    status?: TaskStatus
    priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
    assignedToId?: number
    dueFrom?: Date
    dueTo?: Date
    followUpView?: 'today' | 'overdue' | 'upcoming' | 'completed'
    userId?: number
    isAdmin?: boolean
}) {
    const page = Math.max(query.page ?? 1, 1)
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100)

    const now = new Date()
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)

    const startOfTomorrow = new Date(startOfToday)
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1)

    let followUpFilter = {}

    switch (query.followUpView) {
        case 'today':
            followUpFilter = {
                status: { in: ['OPEN', 'IN_PROGRESS'] as TaskStatus[] },
                dueAt: {
                    gte: startOfToday,
                    lt: startOfTomorrow,
                },
            }
            break

        case 'overdue':
            followUpFilter = {
                status: { in: ['OPEN', 'IN_PROGRESS'] as TaskStatus[] },
                dueAt: { lt: startOfToday },
            }
            break

        case 'upcoming':
            followUpFilter = {
                status: { in: ['OPEN', 'IN_PROGRESS'] as TaskStatus[] },
                dueAt: { gte: startOfTomorrow },
            }
            break

        case 'completed':
            followUpFilter = {
                status: 'COMPLETED' as TaskStatus,
            }
            break
    }

    const userFilter = query.isAdmin
        ? (query.assignedToId ? { assignedToId: query.assignedToId } : {})
        : query.userId
            ? {
                OR: [
                    { assignedToId: query.userId },
                    { createdById: query.userId },
                ],
            }
            : (query.assignedToId ? { assignedToId: query.assignedToId } : {});

    const where = {
        ...followUpFilter,
        ...userFilter,
        ...(query.status && !query.followUpView ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(!query.followUpView && (query.dueFrom || query.dueTo)
            ? {
                dueAt: {
                    ...(query.dueFrom ? { gte: query.dueFrom } : {}),
                    ...(query.dueTo ? { lte: query.dueTo } : {}),
                },
            }
            : {}),
    }

    const [items, total] = await Promise.all([
        prisma.task.findMany({
            where,
            include: taskListInclude,
            orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
            skip: (page - 1) * limit,
            take: limit,
        }),
        prisma.task.count({ where }),
    ])

    return {
        items,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    }
}

export async function getTaskById(id: number) {
    const task = await prisma.task.findUnique({
        where: { id },
        include: taskInclude,
    })

    if (!task) throw new TaskServiceError('Task not found', 404)

    return task
}


export async function updateTask(id: number, data: TaskInput, actorId?: number) {
    const existing = await prisma.task.findUnique({ where: { id } })

    if (!existing) {
        throw new TaskServiceError('Task not found', 404)
    }

    await validateReferences(data)

    const dueDateChanged =
        data.dueAt !== undefined &&
        data.dueAt !== null &&
        new Date(data.dueAt as string | Date).getTime() !== existing.dueAt.getTime()

    if (dueDateChanged && actorId) {
        await prisma.taskRescheduleHistory.create({
            data: {
                taskId: id,
                previousDueAt: existing.dueAt,
                newDueAt: new Date(data.dueAt as string | Date),
                rescheduledById: actorId,
                note: (data.rescheduleNote as string) || (data.note as string) || null,
            },
        })
    }

    const { rescheduleNote, note: _n, ...cleanData } = data

    // When a task is rescheduled (due date changed) or explicitly set to OPEN / IN_PROGRESS,
    // ensure the task is reopened and completion/cancellation fields are cleared.
    const shouldReopen =
        (dueDateChanged && !data.status) ||
        data.status === 'OPEN' ||
        data.status === 'IN_PROGRESS';

    const nextStatus = (data.status as TaskStatus) || (dueDateChanged ? ('OPEN' as TaskStatus) : existing.status);

    const updated = await prisma.task.update({
        where: { id },
        data: {
            ...cleanData,
            status: nextStatus,
            ...(dueDateChanged ? { rescheduleCount: { increment: 1 } } : {}),
            ...(nextStatus === 'COMPLETED' && !existing.completedAt
                ? { completedAt: new Date(), completedById: actorId ?? null }
                : {}),
            ...(shouldReopen
                ? {
                    completedAt: null,
                    completedById: null,
                    completionNote: null,
                    cancelReasonId: null,
                }
                : {}),
        },
        include: taskInclude,
    })

    // Notify only when the task is assigned to a different user.
    const newAssigneeId = updated.assignedToId

    if (
        data.assignedToId !== undefined &&
        newAssigneeId !== existing.assignedToId
    ) {
        try {
            await createInAppNotification({
                userId: newAssigneeId,
                type: 'TASK_ASSIGNED',
                title: 'Task reassigned to you',
                body: `You have been assigned a task: ${updated.title}`,
                entityType: 'task',
                entityId: updated.id,
            })
        } catch (error) {
            console.error(
                'Failed to create task reassignment notification:',
                error,
            )
        }
    }

    void logAudit({
        actorId: actorId ?? null,
        action: dueDateChanged ? 'RESCHEDULE' : 'UPDATE',
        entityType: 'TASK',
        entityId: updated.id,
        before: {
            status: existing.status,
            dueAt: existing.dueAt?.toISOString(),
            assignedToId: existing.assignedToId,
        },
        after: {
            status: updated.status,
            dueAt: updated.dueAt?.toISOString(),
            assignedToId: updated.assignedToId,
            title: updated.title,
        },
    })

    return updated
}


export async function updateTaskStatus(
    id: number,
    status: TaskStatus,
    actorId: number,
    completionNote?: string,
    cancelReason?: string,
    cancelReasonId?: number,
) {
    const existing = await prisma.task.findUnique({ where: { id } })
    
    if (!existing) throw new TaskServiceError('Task not found', 404)

    let resolvedCancelReasonId = cancelReasonId;
    if (status === 'CANCELLED' && !resolvedCancelReasonId && cancelReason) {
        let found = await prisma.reason.findFirst({
            where: { name: cancelReason, type: 'TASK_CANCELLED' },
        });
        if (!found) {
            found = await prisma.reason.create({
                data: { name: cancelReason, type: 'TASK_CANCELLED' },
            });
        }
        resolvedCancelReasonId = found.id;
    }

    const updated = await prisma.task.update({
        where: { id },
        data: {
            status,
            completedAt: status === 'COMPLETED' ? new Date() : null,
            completedById: status === 'COMPLETED' ? actorId : null,
            completionNote:
                status === 'COMPLETED' ? completionNote?.trim() || null : null,
            cancelReasonId:
                status === 'CANCELLED' ? (resolvedCancelReasonId ?? existing.cancelReasonId) : null,
        },
        include: taskInclude,
    })

    void logAudit({
        actorId,
        action: status === 'COMPLETED' ? 'COMPLETE' : status === 'CANCELLED' ? 'CANCEL' : 'STATUS_CHANGE',
        entityType: 'TASK',
        entityId: id,
        before: { status: existing.status },
        after: {
            status,
            title: updated.title,
            completionNote: status === 'COMPLETED' ? completionNote : undefined,
            cancelReason: status === 'CANCELLED' ? cancelReason : undefined,
        },
    })

    return updated
}

export async function deleteTask(id: number) {
    const task = await prisma.task.findUnique({ where: { id } })

    if (!task) throw new TaskServiceError('Task not found', 404)

    if (task.status === 'COMPLETED') {
        throw new TaskServiceError('Completed tasks cannot be deleted', 409)
    }

    void logAudit({
        action: 'DELETE',
        entityType: 'TASK',
        entityId: id,
        before: { title: task.title, status: task.status },
    })

    return prisma.task.delete({ where: { id } })
}

export async function getTaskOptions() {
    const [users, leads, deals, cancelReasons] = await Promise.all([
        prisma.user.findMany({
            where: { isActive: true, deletedAt: null },
            select: {
                id: true,
                name: true,
                email: true,
                employeeProfile: {
                    select: { avatarPath: true, designationTitle: true },
                },
            },
            orderBy: { name: 'asc' },
        }),
        prisma.lead.findMany({
            where: { deletedAt: null },
            select: { id: true, contactName: true, companyName: true },
            orderBy: { contactName: 'asc' },
            take: 100,
        }),
        prisma.deal.findMany({
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
            take: 100,
        }),
        prisma.reason.findMany({
            where: { isActive: true, type: 'TASK_CANCELLED' },
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        }),
    ])

    const priorities: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']
    const statuses: TaskStatus[] = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']

    return {
        users: users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            avatarPath: u.employeeProfile?.avatarPath ?? null,
            designationTitle: u.employeeProfile?.designationTitle ?? null,
        })),
        leads,
        deals,
        cancelReasons,
        priorities,
        statuses,
    }
}


export async function getFollowUpStats(userId: number, isAdmin: boolean) {
    const now = new Date()
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)

    const startOfTomorrow = new Date(startOfToday)
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1)

    const baseWhere = isAdmin
        ? {}
        : {
            OR: [
                { assignedToId: userId },
                { createdById: userId },
            ],
        }

    const [dueToday, overdue, upcoming, completed, all] = await Promise.all([
        prisma.task.count({
            where: {
                ...baseWhere,
                status: { in: ['OPEN', 'IN_PROGRESS'] },
                dueAt: { gte: startOfToday, lt: startOfTomorrow },
            },
        }),
        prisma.task.count({
            where: {
                ...baseWhere,
                status: { in: ['OPEN', 'IN_PROGRESS'] },
                dueAt: { lt: startOfToday },
            },
        }),
        prisma.task.count({
            where: {
                ...baseWhere,
                status: { in: ['OPEN', 'IN_PROGRESS'] },
                dueAt: { gte: startOfTomorrow },
            },
        }),
        prisma.task.count({
            where: {
                ...baseWhere,
                status: 'COMPLETED',
            },
        }),
        prisma.task.count({
            where: baseWhere,
        }),
    ])

    return {
        dueToday,
        overdue,
        upcoming,
        completed,
        all,
    }
}

export async function sendManualTaskReminder(input: {
    taskId: number
    senderUserId: number
    customNote?: string
}) {
    const task = await prisma.task.findUnique({
        where: { id: input.taskId },
        include: {
            assignedTo: { select: { id: true, name: true, email: true, phone: true } },
            createdBy: { select: { id: true, name: true } },
        },
    })

    if (!task) {
        throw new TaskServiceError('Task not found', 404)
    }

    if (task.status === 'COMPLETED' || task.status === 'CANCELLED') {
        throw new TaskServiceError(`Cannot send reminder for a ${task.status.toLowerCase()} task`, 400)
    }

    const sender = await prisma.user.findFirst({
        where: { id: input.senderUserId, isActive: true, deletedAt: null },
        select: { id: true, name: true, email: true },
    })

    if (!sender) {
        throw new TaskServiceError('Sender user was not found or is inactive', 400)
    }

    const senderName = sender.name || 'Manager'
    const notifTitle = `Reminder: ${task.title}`
    const notifBody = input.customNote?.trim()
        ? `Reminder from ${senderName}: ${input.customNote.trim()}`
        : `Reminder from ${senderName}: Task "${task.title}" requires your attention.`

    // 1. Dispatch in-app notification (which automatically dispatches Email and WhatsApp if enabled)
    const notification = await createInAppNotification({
        userId: task.assignedToId,
        type: 'TASK_MANUAL_REMINDER',
        title: notifTitle,
        body: notifBody,
        entityType: 'task',
        entityId: task.id,
    })

    // 2. Log Activity in Task timeline
    await prisma.activity.create({
        data: {
            type: 'REMINDER',
            outcome: 'MANUAL_REMINDER_SENT',
            notes: input.customNote?.trim()
                ? `Manual reminder sent by ${senderName}: ${input.customNote.trim()}`
                : `Manual reminder sent by ${senderName}`,
            occurredAt: new Date(),
            performedById: sender.id,
            taskId: task.id,
            leadId: task.leadId,
            dealId: task.dealId,
            customerId: task.customerId,
            companyId: task.companyId,
        },
    })

    // 3. Log Audit
    await logAudit({
        actorId: sender.id,
        action: 'TASK_MANUAL_REMINDER',
        entityType: 'Task',
        entityId: task.id,
        after: {
            taskId: task.id,
            recipientId: task.assignedToId,
            recipientName: task.assignedTo.name,
            customNote: input.customNote?.trim() || null,
        },
    })

    return {
        success: true,
        message: `Reminder sent to ${task.assignedTo.name}`,
        recipientName: task.assignedTo.name,
        notificationId: notification.id,
    }
}

export async function ensureTaskPermissions(): Promise<void> {
    try {
        const definitions = [
            ['tasks.view', 'View tasks'],
            ['tasks.viewAll', 'View team task progress and all employee tasks'],
            ['tasks.create', 'Create tasks'],
            ['tasks.edit', 'Edit tasks'],
            ['tasks.delete', 'Delete tasks'],
        ] as const

        const { newlyCreatedPermissions } = await syncModulePermissions(definitions)
        if (newlyCreatedPermissions.length === 0) return

        const nonAdminRoles = await prisma.role.findMany({
            where: { name: { not: 'ADMIN' } },
            select: { id: true, name: true },
        })

        for (const role of nonAdminRoles) {
            const upper = role.name.toUpperCase()
            const isManager =
                ['SALES_MANAGER', 'HR_MANAGER', 'HR_ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(
                    upper,
                ) || upper.includes('MANAGER')

            const toAssign = newlyCreatedPermissions.filter((perm) =>
                perm.code === 'tasks.viewAll' ? isManager : upper !== 'REPORT_VIEWER',
            )

            if (toAssign.length > 0) {
                await prisma.rolePermission.createMany({
                    data: toAssign.map((permission) => ({
                        roleId: role.id,
                        permissionId: permission.id,
                    })),
                    skipDuplicates: true,
                })
            }
        }
    } catch (error) {
        console.error('[TaskService] Failed to ensure task permissions:', error)
    }
}

function resolveRelatedLabel(task: {
    deal?: { name: string } | null
    lead?: { contactName: string; companyName: string | null } | null
    company?: { name: string } | null
    meeting?: { title: string } | null
    customerId?: number | null
}): { kind: string; label: string } | null {
    if (task.deal?.name) return { kind: 'Deal', label: task.deal.name }
    if (task.lead?.contactName) {
        return {
            kind: 'Lead',
            label: task.lead.companyName
                ? `${task.lead.contactName} (${task.lead.companyName})`
                : task.lead.contactName,
        }
    }
    if (task.company?.name) return { kind: 'Company', label: task.company.name }
    if (task.meeting?.title) return { kind: 'Meeting', label: task.meeting.title }
    if (task.customerId) return { kind: 'Customer', label: `Customer #${task.customerId}` }
    return null
}

export async function getTaskProgressSummary(query: {
    period: TaskProgressPeriod
    priority?: Priority
    assignedToId?: number
    departmentId?: number
}) {
    const now = new Date()
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)

    const startOfTomorrow = new Date(startOfToday)
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1)

    let periodStart: Date | undefined
    if (query.period !== 'all') {
        const days = query.period === '7d' ? 7 : query.period === '30d' ? 30 : 90
        periodStart = new Date(startOfToday)
        periodStart.setDate(periodStart.getDate() - (days - 1))
    }

    const where: Prisma.TaskWhereInput = {
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.assignedToId ? { assignedToId: query.assignedToId } : {}),
        ...(query.departmentId
            ? { assignedTo: { employeeProfile: { is: { departmentId: query.departmentId } } } }
            : {}),
        ...(periodStart
            ? {
                  OR: [
                      { createdAt: { gte: periodStart } },
                      { dueAt: { gte: periodStart } },
                      { status: { in: ['OPEN', 'IN_PROGRESS'] } },
                  ],
              }
            : {}),
    }

    const [tasks, users, departments] = await Promise.all([
        prisma.task.findMany({
            where,
            select: {
                id: true,
                title: true,
                description: true,
                status: true,
                priority: true,
                dueAt: true,
                createdAt: true,
                updatedAt: true,
                completedAt: true,
                completionNote: true,
                rescheduleCount: true,
                assignedToId: true,
                createdById: true,
                customerId: true,
                assignedTo: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        employeeProfile: {
                            select: {
                                avatarPath: true,
                                designationTitle: true,
                                department: { select: { id: true, name: true } },
                            },
                        },
                    },
                },
                createdBy: { select: { id: true, name: true } },
                completedBy: { select: { id: true, name: true } },
                lead: { select: { id: true, contactName: true, companyName: true } },
                deal: { select: { id: true, name: true } },
                company: { select: { id: true, name: true } },
                meeting: { select: { id: true, title: true } },
                cancelReason: { select: { name: true } },
                activities: {
                    orderBy: { occurredAt: 'desc' },
                    take: 3,
                    select: {
                        id: true,
                        type: true,
                        outcome: true,
                        notes: true,
                        occurredAt: true,
                        performedBy: { select: { id: true, name: true } },
                    },
                },
                rescheduleHistory: {
                    orderBy: { createdAt: 'desc' },
                    take: 2,
                    select: {
                        id: true,
                        previousDueAt: true,
                        newDueAt: true,
                        rescheduledById: true,
                        note: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: [{ dueAt: 'asc' }, { updatedAt: 'desc' }],
        }),
        prisma.user.findMany({
            where: {
                deletedAt: null,
                isActive: true,
                ...(query.departmentId
                    ? { employeeProfile: { is: { departmentId: query.departmentId } } }
                    : {}),
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: { select: { name: true } },
                employeeProfile: {
                    select: {
                        avatarPath: true,
                        designationTitle: true,
                        department: { select: { id: true, name: true } },
                    },
                },
            },
            orderBy: { name: 'asc' },
        }),
        prisma.hrDepartment.findMany({
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
        }),
    ])

    const userNameMap = new Map(users.map((u) => [u.id, u.name]))

    let open = 0
    let inProgress = 0
    let completed = 0
    let cancelled = 0
    let overdue = 0
    let dueToday = 0
    let upcoming = 0
    let rescheduledTasks = 0
    let totalReschedules = 0
    let urgentActive = 0
    let onTimeCount = 0
    let completedWithDatesCount = 0
    let completionHoursSum = 0

    const priorityMap: Record<
        Priority,
        { priority: Priority; total: number; active: number; completed: number; overdue: number }
    > = {
        URGENT: { priority: 'URGENT', total: 0, active: 0, completed: 0, overdue: 0 },
        HIGH: { priority: 'HIGH', total: 0, active: 0, completed: 0, overdue: 0 },
        MEDIUM: { priority: 'MEDIUM', total: 0, active: 0, completed: 0, overdue: 0 },
        LOW: { priority: 'LOW', total: 0, active: 0, completed: 0, overdue: 0 },
    }

    type EmpBucket = {
        userId: number
        name: string
        email: string
        avatarPath: string | null
        departmentName: string | null
        designationTitle: string | null
        total: number
        open: number
        inProgress: number
        completed: number
        cancelled: number
        overdue: number
        dueToday: number
        rescheduledCount: number
        lastActivityAt: Date | null
    }

    const empMap = new Map<number, EmpBucket>()
    for (const u of users) {
        if (query.assignedToId && u.id !== query.assignedToId) continue
        empMap.set(u.id, {
            userId: u.id,
            name: u.name,
            email: u.email,
            avatarPath: u.employeeProfile?.avatarPath ?? null,
            departmentName: u.employeeProfile?.department?.name ?? null,
            designationTitle: u.employeeProfile?.designationTitle ?? null,
            total: 0,
            open: 0,
            inProgress: 0,
            completed: 0,
            cancelled: 0,
            overdue: 0,
            dueToday: 0,
            rescheduledCount: 0,
            lastActivityAt: null,
        })
    }

    const attentionTasks: Array<{
        id: number
        title: string
        status: TaskStatus
        priority: Priority
        dueAt: string
        daysOverdue: number
        rescheduleCount: number
        assignedTo: { id: number; name: string; avatarPath: string | null }
        relatedTo: { kind: string; label: string } | null
        latestUpdate: { notes: string | null; occurredAt: string; byName: string | null } | null
    }> = []

    const trackerTasks: Array<{
        id: number
        title: string
        description: string | null
        status: TaskStatus
        priority: Priority
        dueAt: string
        createdAt: string
        updatedAt: string
        completedAt: string | null
        completedByName: string | null
        completionNote: string | null
        cancelReason: string | null
        rescheduleCount: number
        daysOverdue: number
        assignedTo: {
            id: number
            name: string
            avatarPath: string | null
            departmentName: string | null
        }
        createdByName: string
        lead: { id: number; name: string } | null
        deal: { id: number; name: string } | null
        customerId: number | null
        company: { id: number; name: string } | null
        meeting: { id: number; title: string } | null
        relatedTo: { kind: string; label: string } | null
        latestNote: string | null
        latestNoteBy: string | null
        latestNoteAt: string | null
    }> = []

    const activityFeed: Array<{
        id: string
        kind: 'UPDATE' | 'REMINDER' | 'RESCHEDULE' | 'COMPLETED' | 'CREATED'
        taskId: number
        taskTitle: string
        taskStatus: TaskStatus
        actorName: string
        assigneeName: string
        message: string
        timestamp: string
    }> = []

    // 14-day velocity buckets
    const trendDays = 14
    const trendStart = new Date(startOfToday)
    trendStart.setDate(trendStart.getDate() - (trendDays - 1))
    const trendBuckets = new Map<
        string,
        { date: string; label: string; created: number; completed: number }
    >()
    for (let i = 0; i < trendDays; i++) {
        const d = new Date(trendStart)
        d.setDate(d.getDate() + i)
        const key = d.toISOString().slice(0, 10)
        trendBuckets.set(key, {
            date: key,
            label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            created: 0,
            completed: 0,
        })
    }

    for (const task of tasks) {
        const isActive = task.status === 'OPEN' || task.status === 'IN_PROGRESS'
        const isOverdue = isActive && task.dueAt < startOfToday
        const isDueToday =
            isActive && task.dueAt >= startOfToday && task.dueAt < startOfTomorrow
        const isUpcoming = isActive && task.dueAt >= startOfTomorrow

        if (task.status === 'OPEN') open += 1
        else if (task.status === 'IN_PROGRESS') inProgress += 1
        else if (task.status === 'COMPLETED') completed += 1
        else if (task.status === 'CANCELLED') cancelled += 1

        if (isOverdue) overdue += 1
        if (isDueToday) dueToday += 1
        if (isUpcoming) upcoming += 1

        if (task.rescheduleCount > 0) {
            rescheduledTasks += 1
            totalReschedules += task.rescheduleCount
        }
        if (isActive && (task.priority === 'URGENT' || task.priority === 'HIGH')) {
            urgentActive += 1
        }

        if (task.status === 'COMPLETED' && task.completedAt) {
            completedWithDatesCount += 1
            const endOfDueDay = new Date(task.dueAt)
            endOfDueDay.setHours(23, 59, 59, 999)
            if (task.completedAt <= endOfDueDay) {
                onTimeCount += 1
            }
            const hours = (task.completedAt.getTime() - task.createdAt.getTime()) / 3_600_000
            if (hours >= 0) completionHoursSum += hours
        }

        const pBucket = priorityMap[task.priority]
        pBucket.total += 1
        if (isActive) pBucket.active += 1
        if (task.status === 'COMPLETED') pBucket.completed += 1
        if (isOverdue) pBucket.overdue += 1

        // Ensure assignee bucket exists even if user became inactive
        if (!empMap.has(task.assignedToId)) {
            empMap.set(task.assignedToId, {
                userId: task.assignedToId,
                name: task.assignedTo.name,
                email: task.assignedTo.email,
                avatarPath: task.assignedTo.employeeProfile?.avatarPath ?? null,
                departmentName: task.assignedTo.employeeProfile?.department?.name ?? null,
                designationTitle: task.assignedTo.employeeProfile?.designationTitle ?? null,
                total: 0,
                open: 0,
                inProgress: 0,
                completed: 0,
                cancelled: 0,
                overdue: 0,
                dueToday: 0,
                rescheduledCount: 0,
                lastActivityAt: null,
            })
        }

        const emp = empMap.get(task.assignedToId)!
        emp.total += 1
        if (task.status === 'OPEN') emp.open += 1
        else if (task.status === 'IN_PROGRESS') emp.inProgress += 1
        else if (task.status === 'COMPLETED') emp.completed += 1
        else if (task.status === 'CANCELLED') emp.cancelled += 1
        if (isOverdue) emp.overdue += 1
        if (isDueToday) emp.dueToday += 1
        emp.rescheduledCount += task.rescheduleCount

        const latestAct = task.activities[0]
        const latestMoment =
            latestAct && latestAct.occurredAt > task.updatedAt
                ? latestAct.occurredAt
                : task.updatedAt
        if (!emp.lastActivityAt || latestMoment > emp.lastActivityAt) {
            emp.lastActivityAt = latestMoment
        }

        // Velocity trend
        const createdKey = task.createdAt.toISOString().slice(0, 10)
        const createdBucket = trendBuckets.get(createdKey)
        if (createdBucket) createdBucket.created += 1

        if (task.completedAt) {
            const completedKey = task.completedAt.toISOString().slice(0, 10)
            const completedBucket = trendBuckets.get(completedKey)
            if (completedBucket) completedBucket.completed += 1
        }

        // Needs attention queue (overdue or urgent/high active)
        const daysOverdue = isOverdue
            ? Math.max(
                  1,
                  Math.floor((startOfToday.getTime() - task.dueAt.getTime()) / 86_400_000),
              )
            : 0
        const relatedTo = resolveRelatedLabel({ ...task, customerId: task.customerId })

        const resolvedNote =
            latestAct?.notes?.trim() ||
            (task.status === 'COMPLETED' ? task.completionNote?.trim() : null) ||
            (task.status === 'CANCELLED' ? task.cancelReason?.name : null) ||
            task.description?.trim() ||
            null

        trackerTasks.push({
            id: task.id,
            title: task.title,
            description: task.description ?? null,
            status: task.status,
            priority: task.priority,
            dueAt: task.dueAt.toISOString(),
            createdAt: task.createdAt.toISOString(),
            updatedAt: task.updatedAt.toISOString(),
            completedAt: task.completedAt ? task.completedAt.toISOString() : null,
            completedByName: task.completedBy?.name ?? null,
            completionNote: task.completionNote ?? null,
            cancelReason: task.cancelReason?.name ?? null,
            rescheduleCount: task.rescheduleCount,
            daysOverdue,
            assignedTo: {
                id: task.assignedTo.id,
                name: task.assignedTo.name,
                avatarPath: task.assignedTo.employeeProfile?.avatarPath ?? null,
                departmentName: task.assignedTo.employeeProfile?.department?.name ?? null,
            },
            createdByName: task.createdBy?.name ?? '',
            lead: task.lead ? { id: task.lead.id, name: task.lead.contactName } : null,
            deal: task.deal ? { id: task.deal.id, name: task.deal.name } : null,
            customerId: task.customerId ?? null,
            company: task.company ? { id: task.company.id, name: task.company.name } : null,
            meeting: task.meeting ? { id: task.meeting.id, title: task.meeting.title } : null,
            relatedTo,
            latestNote: resolvedNote,
            latestNoteBy: latestAct?.performedBy?.name ?? null,
            latestNoteAt: latestAct ? latestAct.occurredAt.toISOString() : null,
        })

        if (isOverdue || (isActive && (task.priority === 'URGENT' || task.priority === 'HIGH'))) {
            attentionTasks.push({
                id: task.id,
                title: task.title,
                status: task.status,
                priority: task.priority,
                dueAt: task.dueAt.toISOString(),
                daysOverdue,
                rescheduleCount: task.rescheduleCount,
                assignedTo: {
                    id: task.assignedTo.id,
                    name: task.assignedTo.name,
                    avatarPath: task.assignedTo.employeeProfile?.avatarPath ?? null,
                },
                relatedTo,
                latestUpdate: latestAct
                    ? {
                          notes: latestAct.notes,
                          occurredAt: latestAct.occurredAt.toISOString(),
                          byName: latestAct.performedBy?.name ?? null,
                      }
                    : null,
            })
        }

        // Activity feed events
        for (const act of task.activities) {
            const isReminder = act.type === 'REMINDER' || act.outcome === 'MANUAL_REMINDER_SENT'
            activityFeed.push({
                id: `act-${act.id}`,
                kind: isReminder ? 'REMINDER' : 'UPDATE',
                taskId: task.id,
                taskTitle: task.title,
                taskStatus: task.status,
                actorName: act.performedBy?.name ?? task.assignedTo.name,
                assigneeName: task.assignedTo.name,
                message: act.notes?.trim() || (isReminder ? 'Sent a task reminder' : 'Posted a task update'),
                timestamp: act.occurredAt.toISOString(),
            })
        }

        for (const resch of task.rescheduleHistory) {
            const actorName = userNameMap.get(resch.rescheduledById) ?? task.assignedTo.name
            const prevStr = resch.previousDueAt.toISOString().slice(0, 10)
            const nextStr = resch.newDueAt.toISOString().slice(0, 10)
            activityFeed.push({
                id: `resch-${resch.id}`,
                kind: 'RESCHEDULE',
                taskId: task.id,
                taskTitle: task.title,
                taskStatus: task.status,
                actorName,
                assigneeName: task.assignedTo.name,
                message: resch.note?.trim()
                    ? `Rescheduled due date (${prevStr} → ${nextStr}): ${resch.note.trim()}`
                    : `Rescheduled due date from ${prevStr} to ${nextStr}`,
                timestamp: resch.createdAt.toISOString(),
            })
        }

        if (task.status === 'COMPLETED' && task.completedAt) {
            activityFeed.push({
                id: `comp-${task.id}`,
                kind: 'COMPLETED',
                taskId: task.id,
                taskTitle: task.title,
                taskStatus: task.status,
                actorName: task.completedBy?.name ?? task.assignedTo.name,
                assigneeName: task.assignedTo.name,
                message: task.completionNote?.trim()
                    ? `Completed task: ${task.completionNote.trim()}`
                    : 'Marked task as completed',
                timestamp: task.completedAt.toISOString(),
            })
        }
    }

    const total = tasks.length
    const actionableDenominator = Math.max(0, total - cancelled)
    const completionRate =
        actionableDenominator > 0 ? Math.round((completed / actionableDenominator) * 100) : 0
    const onTimeRate =
        completedWithDatesCount > 0
            ? Math.round((onTimeCount / completedWithDatesCount) * 100)
            : 0
    const avgCompletionHours =
        completedWithDatesCount > 0
            ? Number((completionHoursSum / completedWithDatesCount).toFixed(1))
            : null

    const priorityRank: Record<Priority, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }
    attentionTasks.sort((a, b) => {
        if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue
        const pDiff = priorityRank[a.priority] - priorityRank[b.priority]
        if (pDiff !== 0) return pDiff
        return a.dueAt.localeCompare(b.dueAt)
    })

    activityFeed.sort((a, b) => b.timestamp.localeCompare(a.timestamp))

    const employeeProgress = Array.from(empMap.values())
        .map((e) => {
            const denom = Math.max(0, e.total - e.cancelled)
            return {
                userId: e.userId,
                name: e.name,
                email: e.email,
                avatarPath: e.avatarPath,
                departmentName: e.departmentName,
                designationTitle: e.designationTitle,
                total: e.total,
                open: e.open,
                inProgress: e.inProgress,
                completed: e.completed,
                cancelled: e.cancelled,
                overdue: e.overdue,
                dueToday: e.dueToday,
                rescheduledCount: e.rescheduledCount,
                completionRate: denom > 0 ? Math.round((e.completed / denom) * 100) : 0,
                lastActivityAt: e.lastActivityAt ? e.lastActivityAt.toISOString() : null,
            }
        })
        .sort((a, b) => {
            if (b.overdue !== a.overdue) return b.overdue - a.overdue
            const aActive = a.open + a.inProgress
            const bActive = b.open + b.inProgress
            if (bActive !== aActive) return bActive - aActive
            if (b.total !== a.total) return b.total - a.total
            return a.name.localeCompare(b.name)
        })

    return {
        period: query.period,
        generatedAt: now.toISOString(),
        summary: {
            total,
            open,
            inProgress,
            completed,
            cancelled,
            overdue,
            dueToday,
            upcoming,
            completionRate,
            onTimeRate,
            avgCompletionHours,
            rescheduledTasks,
            totalReschedules,
            urgentActive,
        },
        priorityBreakdown: [
            priorityMap.URGENT,
            priorityMap.HIGH,
            priorityMap.MEDIUM,
            priorityMap.LOW,
        ],
        dailyTrend: Array.from(trendBuckets.values()),
        employeeProgress,
        attentionTasks: attentionTasks.slice(0, 15),
        trackerTasks: trackerTasks.slice(0, 200),
        recentActivity: activityFeed.slice(0, 20),
        departments,
        employees: users.map((u) => ({ id: u.id, name: u.name })),
    }
}
