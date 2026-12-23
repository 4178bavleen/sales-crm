import { Router } from 'express'
import { prisma } from '../../config/database.js'
import { authenticateToken } from '../auth/auth.middleware.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import {
  createTaskController,
  deleteTaskController,
  getFollowUpStatsController,
  getTaskController,
  getTaskOptionsController,
  listTasksController,
  updateTaskController,
  updateTaskStatusController,
} from '../tasks/task.controller.js'
import { createActivityController } from '../activities/activity.controller.js'

const FOLLOW_UP_PERMISSION_DEFINITIONS = [
  ['follow_ups.view', 'View follow-ups'],
  ['follow_ups.viewAll', 'View all team follow-ups'],
  ['follow_ups.create', 'Create follow-ups'],
  ['follow_ups.edit', 'Reschedule, complete, and update follow-ups'],
  ['follow_ups.delete', 'Delete follow-ups'],
] as const

export async function ensureFollowUpPermissions(): Promise<void> {
  try {
    const { newlyCreatedPermissions } = await syncModulePermissions(FOLLOW_UP_PERMISSION_DEFINITIONS)
    if (newlyCreatedPermissions.length === 0) return

    const managerDefaults = new Set([
      'follow_ups.view',
      'follow_ups.viewAll',
      'follow_ups.create',
      'follow_ups.edit',
      'follow_ups.delete',
    ])
    const employeeDefaults = new Set([
      'follow_ups.view',
      'follow_ups.create',
      'follow_ups.edit',
      'follow_ups.delete',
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
    console.error('Failed to sync follow-up permissions:', err)
  }
}

void ensureFollowUpPermissions()

const router = Router()
router.use(authenticateToken)

router.get('/', requirePermission('follow_ups.view'), listTasksController)
router.get('/stats', requirePermission('follow_ups.view'), getFollowUpStatsController)
router.get('/options', requireAnyPermission('follow_ups.view', 'follow_ups.create', 'follow_ups.edit'), getTaskOptionsController)
router.get('/:id', requirePermission('follow_ups.view'), getTaskController)
router.post('/', requirePermission('follow_ups.create'), createTaskController)
router.post('/activities', requireAnyPermission('follow_ups.edit', 'follow_ups.create'), createActivityController)
router.patch('/:id', requirePermission('follow_ups.edit'), updateTaskController)
router.patch('/:id/status', requirePermission('follow_ups.edit'), updateTaskStatusController)
router.delete('/:id', requirePermission('follow_ups.delete'), deleteTaskController)

export default router
