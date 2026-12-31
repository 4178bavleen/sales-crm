import type { NextFunction, Request, Response } from 'express'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import {
  createTask,
  deleteTask,
  getTaskById,
  getFollowUpStats,
  getTaskOptions,
  getTaskProgressSummary,
  listTasks,
  sendManualTaskReminder,
  TaskServiceError,
  updateTask,
  updateTaskStatus,
} from './task.service.js'
import {
  parseId,
  parseTaskInput,
  parseTaskProgressQuery,
  parseTaskStatus,
  TaskValidationError,
} from './task.validation.js'

function actorId(req: AuthenticatedRequest): number {
  if (!req.user?.id) {
    throw new TaskServiceError('Authentication required', 401)
  }

  return Number(req.user.id)
}

function handleError(
  error: unknown,
  res: Response,
  next: NextFunction,
) {
  if (error instanceof TaskValidationError) {
    res.status(400).json({ success: false, message: error.message })
    return
  }

  if (error instanceof TaskServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function createTaskController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await createTask(
      parseTaskInput(req.body as Record<string, unknown>),
      actorId(req),
    )

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: task,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function listTasksController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = req.query;

    const userId = Number(req.user?.id);
    const isAdmin = canViewAllTasks(req);

    if (!userId || !Number.isSafeInteger(userId)) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    const result = await listTasks({
      page: query.page ? parseId(query.page, 'page') : 1,
      limit: query.limit ? parseId(query.limit, 'limit') : 20,

      status: query.status
        ? parseTaskStatus(query.status)
        : undefined,

      priority: query.priority as
        | 'LOW'
        | 'MEDIUM'
        | 'HIGH'
        | 'URGENT'
        | undefined,

      // Admin/Manager see all tasks (or filter by assignedToId); employees only see their own assigned/created tasks.
      assignedToId: query.assignedToId ? parseId(query.assignedToId, 'assignedToId') : undefined,
      userId,
      isAdmin,

      dueFrom: query.dueFrom
        ? new Date(String(query.dueFrom))
        : undefined,

      dueTo: query.dueTo
        ? new Date(String(query.dueTo))
        : undefined,
      followUpView: query.followUpView
        ? (() => {
          const value = String(query.followUpView)
          if (!['today', 'overdue', 'upcoming', 'completed'].includes(value)) {
            throw new TaskValidationError(
              'followUpView must be today, overdue, upcoming, or completed',
            )
          }
          return value as 'today' | 'overdue' | 'upcoming' | 'completed'
        })()
        : undefined,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleError(error, res, next);
  }
}

function canViewAllTasks(req: AuthenticatedRequest): boolean {
  const role = (req.user?.role ?? '').toUpperCase()
  if (role === 'ADMIN') return true
  if (req.baseUrl.includes('/follow-ups')) {
    return Boolean(req.user?.permissions?.includes('follow_ups.viewAll'))
  }
  return (
    role === 'SALES_MANAGER' ||
    Boolean(req.user?.permissions?.includes('tasks.viewAll'))
  )
}

function assertTaskAccess(req: AuthenticatedRequest, task: { assignedToId: number; createdById: number }) {
  if (canViewAllTasks(req)) return
  const userId = Number(req.user?.id)
  if (task.assignedToId !== userId && task.createdById !== userId) {
    throw new TaskServiceError('You do not have access to this task', 403)
  }
}

export async function getTaskController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await getTaskById(parseId(req.params.id))
    assertTaskAccess(req, task)

    res.json({ success: true, data: task })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateTaskController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = parseTaskInput(
      req.body as Record<string, unknown>,
      true,
    )

    if (Object.keys(data).length === 0) {
      res.status(400).json({
        success: false,
        message: 'Provide at least one field to update',
      })
      return
    }

    const taskId = parseId(req.params.id)
    const existing = await getTaskById(taskId)
    assertTaskAccess(req, existing)

    const task = await updateTask(
      taskId,
      data,
      actorId(req),
    )

    res.json({
      success: true,
      message: 'Task updated successfully',
      data: task,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateTaskStatusController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const status = parseTaskStatus(req.body.status)

    if (
      req.body.completionNote !== undefined &&
      typeof req.body.completionNote !== 'string'
    ) {
      throw new TaskValidationError('completionNote must be a string')
    }

    const cancelReason =
      typeof req.body.cancelReason === 'string'
        ? req.body.cancelReason.trim()
        : undefined

    const cancelReasonId = req.body.cancelReasonId
      ? parseId(req.body.cancelReasonId, 'cancelReasonId')
      : undefined

    const taskId = parseId(req.params.id)
    const existing = await getTaskById(taskId)
    assertTaskAccess(req, existing)

    const task = await updateTaskStatus(
      taskId,
      status,
      actorId(req),
      req.body.completionNote,
      cancelReason,
      cancelReasonId,
    )

    res.json({
      success: true,
      message: 'Task status updated successfully',
      data: task,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function deleteTaskController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const taskId = parseId(req.params.id)
    const existing = await getTaskById(taskId)
    assertTaskAccess(req, existing)

    await deleteTask(taskId)

    res.json({
      success: true,
      message: 'Task deleted successfully',
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getTaskOptionsController(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const options = await getTaskOptions()
    res.json({
      success: true,
      data: options,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getFollowUpStatsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = Number(req.user?.id);
    const isAdmin = canViewAllTasks(req);

    if (!userId || !Number.isSafeInteger(userId)) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    const stats = await getFollowUpStats(userId, isAdmin);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    handleError(error, res, next);
  }
}

export async function getTaskProgressController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = parseTaskProgressQuery(req.query as Record<string, unknown>)
    const data = await getTaskProgressSummary(query)
    res.json({
      success: true,
      data,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function sendManualTaskReminderController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const taskId = parseId(req.params.id, 'taskId');
    const userId = Number(req.user?.id);

    if (!userId || !Number.isSafeInteger(userId)) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
      return;
    }

    const customNote =
      typeof req.body?.customNote === 'string' && req.body.customNote.trim()
        ? req.body.customNote.trim()
        : undefined;

    const result = await sendManualTaskReminder({
      taskId,
      senderUserId: userId,
      customNote,
    });

    res.json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error) {
    handleError(error, res, next);
  }
}
