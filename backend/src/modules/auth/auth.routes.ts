import { Router } from 'express'
import {
  deleteMyAvatar,
  login,
  loginConfig,
  logout,
  me,
  resendMfa,
  uploadMyAvatar,
  verifyMfa,
} from './auth.controller.js'
import { authenticateToken } from './auth.middleware.js'
import { uploadEmployeeFile } from '../users/user-detail.controller.js'

const router = Router()

router.get('/login-config', loginConfig)
router.post('/login', login)
router.post('/mfa/verify', verifyMfa)
router.post('/mfa/resend', resendMfa)

router.get('/me', authenticateToken, me)
router.post('/me/avatar', authenticateToken, uploadEmployeeFile, uploadMyAvatar)
router.delete('/me/avatar', authenticateToken, deleteMyAvatar)
router.post('/logout', authenticateToken, logout)

export default router
