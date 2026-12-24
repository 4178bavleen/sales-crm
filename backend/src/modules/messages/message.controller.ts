import type { NextFunction, Response } from 'express'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import * as messageService from './message.service.js'
import { MessageServiceError } from './message.service.js'
import {
  createDirectSchema,
  idParamSchema,
  listConversationsSchema,
  listMessagesSchema,
  sendMessageSchema,
} from './message.validation.js'

function handleMessageError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    })
    return
  }

  if (error instanceof MessageServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function getOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await messageService.getMessagingOptions(req.user!.id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function getUnreadCountController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const unreadCount = await messageService.getUnreadMessagesCount(req.user!.id)
    res.status(200).json({ success: true, data: { unreadCount } })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function listConversationsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = listConversationsSchema.parse(req.query)
    const data = await messageService.listConversations(req.user!.id, query)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function createDirectController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const input = createDirectSchema.parse(req.body)
    const data = await messageService.getOrCreateDirectConversation(req.user!.id, input)
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function getConversationMessagesController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = idParamSchema.parse(req.params.id)
    const query = listMessagesSchema.parse(req.query)
    const data = await messageService.getConversationMessages(req.user!.id, id, query)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function sendMessageController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = idParamSchema.parse(req.params.id)
    const input = sendMessageSchema.parse(req.body)
    const data = await messageService.sendMessageToConversation(
      req.user!.id,
      id,
      input.body,
    )
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function markReadController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = idParamSchema.parse(req.params.id)
    const data = await messageService.markConversationRead(req.user!.id, id)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}

export async function deleteMessageController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const messageId = idParamSchema.parse(req.params.messageId)
    const isAdmin = req.user?.role?.toUpperCase() === 'ADMIN'
    const data = await messageService.deleteMessage(req.user!.id, isAdmin, messageId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleMessageError(error, res, next)
  }
}
