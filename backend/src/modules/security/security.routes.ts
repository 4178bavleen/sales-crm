import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAdmin } from '../users/user.middleware.js'
import {
  getSecuritySettingsHandler,
  updateSecuritySettingsHandler,
} from './security.controller.js'

const router = Router()

// All security settings routes require authentication and ADMIN access.
router.use(authenticateToken, requireAdmin)

router.get('/', getSecuritySettingsHandler)
router.put('/', updateSecuritySettingsHandler)

export default router
