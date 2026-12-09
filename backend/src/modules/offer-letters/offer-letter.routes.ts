import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requireAnyPermission, requirePermission } from '../permission/permission.middleware.js'
import {
  createOfferLetterController,
  deleteOfferLetterController,
  downloadOfferLetterPdfController,
  duplicateOfferLetterController,
  getOfferLetterByIdController,
  getOfferLetterOptionsController,
  getOfferLetterStatsController,
  listOfferLettersController,
  updateOfferLetterController,
  updateOfferLetterStatusController,
} from './offer-letter.controller.js'
import { ensureOfferLetterPermissions } from './offer-letter.service.js'

void ensureOfferLetterPermissions()

const router = Router()
router.use(authenticateToken)

router.get(
  '/options',
  requireAnyPermission('offer_letters.view', 'offer_letters.create', 'offer_letters.edit'),
  getOfferLetterOptionsController,
)
router.get('/stats', requirePermission('offer_letters.view'), getOfferLetterStatsController)

router.get('/', requirePermission('offer_letters.view'), listOfferLettersController)
router.post('/', requirePermission('offer_letters.create'), createOfferLetterController)
router.get('/:id', requirePermission('offer_letters.view'), getOfferLetterByIdController)
router.get('/:id/pdf', requirePermission('offer_letters.view'), downloadOfferLetterPdfController)
router.patch('/:id', requirePermission('offer_letters.edit'), updateOfferLetterController)
router.patch(
  '/:id/status',
  requireAnyPermission('offer_letters.edit', 'offer_letters.issue'),
  updateOfferLetterStatusController,
)
router.post(
  '/:id/duplicate',
  requirePermission('offer_letters.create'),
  duplicateOfferLetterController,
)
router.delete('/:id', requirePermission('offer_letters.delete'), deleteOfferLetterController)

export default router
