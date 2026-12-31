import { Router } from 'express'
import { authenticateToken } from '../auth/auth.middleware.js'
import { requirePermission } from '../permission/permission.middleware.js'
import { requireAdmin } from '../users/user.middleware.js'
import {
  listInvoicesController,
  listInvoicePaymentsController,
  deleteInvoicePaymentController,
  getInvoiceByIdController,
  createInvoiceController,
  updateInvoiceController,
  deleteInvoiceController,
  recordPaymentController,
  getInvoiceSettingsController,
  updateInvoiceSettingsController,
  getNextInvoiceNumberController,
  getSupportedCurrenciesController,
  downloadInvoicePdfController,
  downloadCustomerReportPdfController,
  downloadGstReportPdfController,
  sendInvoiceEmailController,
  sendInvoiceWhatsAppController,
} from './invoice.controller.js'
import { ensureInvoicePermissions } from './invoice.service.js'

// Automatically ensure invoice permissions are seeded
void ensureInvoicePermissions()

const router = Router()
router.use(authenticateToken)

// Settings (Admin restricted)
router.get('/settings', requireAdmin, getInvoiceSettingsController)
router.put('/settings', requireAdmin, updateInvoiceSettingsController)

// Sequence helper (preview next invoice number)
router.get('/next-number', requirePermission('invoices.view'), getNextInvoiceNumberController)

// Supported currencies from backend
router.get('/currencies', requirePermission('invoices.view'), getSupportedCurrenciesController)

// Payment Ledger & Customer Report PDF (must be defined before /:id)
router.get('/payments', requirePermission('invoices.view'), listInvoicePaymentsController)
router.delete('/payments/:paymentId', requirePermission('invoices.edit'), deleteInvoicePaymentController)
router.get('/customer-report/pdf', requirePermission('invoices.view'), downloadCustomerReportPdfController)
router.get('/gst-report/pdf', requirePermission('invoices.view'), downloadGstReportPdfController)

// CRUD
router.get('/', requirePermission('invoices.view'), listInvoicesController)
router.post('/', requirePermission('invoices.create'), createInvoiceController)
router.get('/:id', requirePermission('invoices.view'), getInvoiceByIdController)
router.patch('/:id', requirePermission('invoices.edit'), updateInvoiceController)
router.delete('/:id', requirePermission('invoices.delete'), deleteInvoiceController)

// Payments
router.post('/:id/payments', requirePermission('invoices.edit'), recordPaymentController)

// PDF & Deliveries
router.get('/:id/pdf', requirePermission('invoices.view'), downloadInvoicePdfController)
router.post('/:id/email', requirePermission('invoices.edit'), sendInvoiceEmailController)
router.post('/:id/whatsapp', requirePermission('invoices.edit'), sendInvoiceWhatsAppController)

export default router
