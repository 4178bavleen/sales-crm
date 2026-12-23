import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAdmin } from './user.middleware.js'
import {
  createEmployeeWithDetailsHandler,
  getUserDetailHandler,
  getUserDetailOptionsHandler,
  updateBankDetailsHandler,
  updateCompanyDetailsHandler,
  updatePersonalDetailsHandler,
  uploadEmployeeAvatarHandler,
  removeEmployeeAvatarHandler,
  uploadEmployeeFile,
  uploadEmployeeIdCardHandler,
} from './user-detail.controller.js'

const router = Router()
router.use(authenticateToken, requireAdmin)

router.get('/details/options', getUserDetailOptionsHandler)
router.post('/details', createEmployeeWithDetailsHandler)
router.get('/:id/details', getUserDetailHandler)
router.put('/:id/details/personal', updatePersonalDetailsHandler)
router.put('/:id/details/bank', updateBankDetailsHandler)
router.put('/:id/details/company', updateCompanyDetailsHandler)
router.post('/:id/details/avatar', uploadEmployeeFile, uploadEmployeeAvatarHandler)
router.delete('/:id/details/avatar', removeEmployeeAvatarHandler)
router.post('/:id/details/id-card', uploadEmployeeFile, uploadEmployeeIdCardHandler)

export default router
