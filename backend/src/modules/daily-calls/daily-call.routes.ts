import { Router } from 'express'
import { prisma } from '../../config/database.js'
import { authenticateToken } from '../auth/auth.middleware.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import { createActivityController, listActivitiesController } from '../activities/activity.controller.js'
import { getTaskOptionsController } from '../tasks/task.controller.js'

const DAILY_CALL_PERMISSION_DEFINITIONS = [
  ['daily_calls.view', 'View daily calls'],
  ['daily_calls.viewAll', 'View all team daily calls'],
  ['daily_calls.create', 'Log daily calls'],
] as const

export async function ensureDailyCallPermissions(): Promise<void> {
  try {
    const { newlyCreatedPermissions } = await syncModulePermissions(DAILY_CALL_PERMISSION_DEFINITIONS)
    if (newlyCreatedPermissions.length === 0) return

    const managerDefaults = new Set([
      'daily_calls.view',
      'daily_calls.viewAll',
      'daily_calls.create',
    ])
    const employeeDefaults = new Set([
      'daily_calls.view',
      'daily_calls.create',
    ])

    const [salesManager, salesEmployee] = await Promise.all([
      prisma.role.findUnique({ where: { name: 'SALES_MANAGER' }, select: { id: true } }),
      prisma.role.findUnique({ where: { name: 'SALES_EMPLOYEE' }, select: { id: true } }),
    ])

    if (salesManager) {
      const ids = newlyCreatedPermissions.filter((p) => managerDefaults.has(p.code)).map((p) => p.id)
      if (ids.length > 0) {
        await prisma.rolePermission.createMany({
          data: ids.map((permissionId) => ({ roleId: salesManager.id, permissionId })),
          skipDuplicates: true,
        })
      }
    }

    if (salesEmployee) {
      const ids = newlyCreatedPermissions.filter((p) => employeeDefaults.has(p.code)).map((p) => p.id)
      if (ids.length > 0) {
        await prisma.rolePermission.createMany({
          data: ids.map((permissionId) => ({ roleId: salesEmployee.id, permissionId })),
          skipDuplicates: true,
        })
      }
    }
  } catch (err) {
    console.error('Failed to sync daily call permissions:', err)
  }
}

void ensureDailyCallPermissions()

const router = Router()
router.use(authenticateToken)

router.get('/', requirePermission('daily_calls.view'), listActivitiesController)
router.get('/options', requireAnyPermission('daily_calls.view', 'daily_calls.create'), getTaskOptionsController)
router.post('/', requirePermission('daily_calls.create'), createActivityController)

export default router
