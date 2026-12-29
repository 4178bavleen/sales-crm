import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAdmin } from '../users/user.middleware.js'
import { getDashboardOverviewController } from './dashboard.controller.js'

const router = Router()

router.use(authenticateToken, requireAdmin)

router.get('/overview', getDashboardOverviewController)

export default router
