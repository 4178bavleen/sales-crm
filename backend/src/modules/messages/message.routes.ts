import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import {
  createDirectController,
  deleteMessageController,
  getConversationMessagesController,
  getOptionsController,
  getUnreadCountController,
  listConversationsController,
  markReadController,
  sendMessageController,
} from './message.controller.js'
import { ensureMessagePermissions } from './message.service.js'

void ensureMessagePermissions()

const router = Router()
router.use(authenticateToken)

router.get(
  '/options',
  requireAnyPermission('messages.view', 'messages.send'),
  getOptionsController,
)
router.get(
  '/unread-count',
  requireAnyPermission('messages.view', 'messages.send'),
  getUnreadCountController,
)
router.get(
  '/conversations',
  requireAnyPermission('messages.view', 'messages.send'),
  listConversationsController,
)
router.post('/direct', requirePermission('messages.send'), createDirectController)
router.get(
  '/conversations/:id',
  requireAnyPermission('messages.view', 'messages.send'),
  getConversationMessagesController,
)
router.post(
  '/conversations/:id/messages',
  requirePermission('messages.send'),
  sendMessageController,
)
router.patch(
  '/conversations/:id/read',
  requireAnyPermission('messages.view', 'messages.send'),
  markReadController,
)
router.delete('/:messageId', requirePermission('messages.send'), deleteMessageController)

export default router
