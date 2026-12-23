import type { NextFunction, Response } from 'express'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import { prisma } from '../../config/database.js'
import { ActivityServiceError, createActivity, getActivityById, listActivities } from './activity.service.js'
import { ActivityValidationError, parseActivityId, parseActivityListQuery, parseCreateActivityInput } from './activity.validation.js'

function actorId(req: AuthenticatedRequest): number {
  const id = Number(req.user?.id)
  if (!Number.isSafeInteger(id) || id <= 0) throw new ActivityServiceError('Authentication required', 401)
  return id
}

function isAdminOrManager(req: AuthenticatedRequest): boolean {
  const role = (req.user?.role ?? '').toUpperCase()
  if (role === 'ADMIN') return true
  if (req.baseUrl.includes('/daily-calls')) {
    return Boolean(req.user?.permissions?.includes('daily_calls.viewAll'))
  }
  if (req.baseUrl.includes('/follow-ups')) {
    return Boolean(req.user?.permissions?.includes('follow_ups.viewAll'))
  }
  return role === 'SALES_MANAGER'
}

async function assertTaskAccess(req: AuthenticatedRequest, taskId: number) {
  if (isAdminOrManager(req)) return
  const userId = actorId(req)
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { assignedToId: true, createdById: true },
  })
  if (!task) throw new ActivityServiceError('Task not found', 404)
  if (task.assignedToId !== userId && task.createdById !== userId) {
    throw new ActivityServiceError('You do not have permission to access this task', 403)
  }
}

function handleError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ActivityValidationError) {
    res.status(400).json({ success: false, message: error.message })
    return
  }
  if (error instanceof ActivityServiceError) {
    res.status(error.statusCode).json({ success: false, message: error.message })
    return
  }
  next(error)
}

export async function createActivityController(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const isDailyCallRoute = req.baseUrl.includes('/daily-calls')
    const isFollowUpRoute = req.baseUrl.includes('/follow-ups')
    const rawBody = {
      ...(req.body as Record<string, unknown>),
      ...(isDailyCallRoute ? { type: 'CALL' } : {}),
    }
    const input = parseCreateActivityInput(rawBody)

    if (typeof input.taskId === 'number') {
      await assertTaskAccess(req, input.taskId)
    } else if (!isAdminOrManager(req) && !isDailyCallRoute && !isFollowUpRoute) {
      throw new ActivityServiceError('Employees can only log activities against their own tasks', 403)
    }

    const activity = await createActivity(input, actorId(req))
    res.status(201).json({ success: true, message: 'Activity logged successfully', data: activity })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function listActivitiesController(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const isDailyCallRoute = req.baseUrl.includes('/daily-calls')
    const rawQuery = {
      ...(req.query as Record<string, unknown>),
      ...(isDailyCallRoute ? { type: 'CALL' } : {}),
    }
    const query = parseActivityListQuery(rawQuery)
    const userId = actorId(req)
    const admin = isAdminOrManager(req)
    if (query.taskId) {
      await assertTaskAccess(req, query.taskId)
    }
    const result = await listActivities({
      ...query,
      performedById: admin ? query.performedById : (query.taskId ? undefined : userId),
      visibleToUserId: admin ? undefined : (!query.taskId ? userId : undefined),
    })
    res.json({ success: true, data: result })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getActivityController(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const activity = await getActivityById(parseActivityId(req.params.id))
    const userId = actorId(req)
    if (!isAdminOrManager(req) && activity.performedById !== userId) {
      res.status(403).json({ success: false, message: 'You do not have permission to view this activity' })
      return
    }
    res.json({ success: true, data: activity })
  } catch (error) {
    handleError(error, res, next)
  }
}
