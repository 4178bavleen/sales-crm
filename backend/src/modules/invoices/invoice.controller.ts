import type { Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { Prisma } from '../../generated/prisma/client.js'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import { AppError } from '../../common/errors/AppErrors.js'
import * as invoiceService from './invoice.service.js'
import { InvoiceServiceError } from './invoice.service.js'
import {
  createInvoiceSchema,
  updateInvoiceSchema,
  listInvoicesSchema,
  listInvoicePaymentsSchema,
  recordPaymentSchema,
  updateInvoiceSettingsSchema,
  sendInvoiceEmailSchema,
  sendInvoiceWhatsAppSchema,
} from './invoice.validation.js'

function handleError(error: unknown, res: Response, next: NextFunction): void {
  if (
    error instanceof ZodError ||
    (error && typeof error === 'object' && (error as any).name === 'ZodError')
  ) {
    const issues = (error as any).issues || []
    const errorDetails = issues.map((issue: any) => issue.message).join(', ')
    res.status(400).json({
      success: false,
      message: errorDetails || 'Validation failed',
      errors: issues.map((issue: any) => ({
        field: Array.isArray(issue.path) ? issue.path.join('.') : '',
        message: issue.message,
      })),
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const target = (error.meta?.target as string[]) || []
      const field = Array.isArray(target) ? target.join(', ') : String(target)
      res.status(409).json({
        success: false,
        message: field.includes('invoiceNumber')
          ? 'An invoice with this invoice number already exists'
          : `Unique constraint violated${field ? ` on ${field}` : ''}`,
      })
      return
    }
    if (error.code === 'P2003') {
      res.status(400).json({
        success: false,
        message: 'A referenced entity (customer, deal, or product) does not exist or has been removed',
      })
      return
    }
    if (error.code === 'P2025') {
      res.status(404).json({
        success: false,
        message: 'The requested record was not found or has been removed',
      })
      return
    }
  }

  if (
    error instanceof Prisma.PrismaClientValidationError ||
    (error && typeof error === 'object' && (error as any).name === 'PrismaClientValidationError')
  ) {
    res.status(400).json({
      success: false,
      message: 'Invalid data format provided for database operation',
    })
    return
  }

  if (
    error instanceof InvoiceServiceError ||
    error instanceof AppError ||
    (error && typeof error === 'object' && ('statusCode' in error || 'status' in error))
  ) {
    const statusCode = (error as any).statusCode || (error as any).status || 400
    res.status(statusCode).json({
      success: false,
      message: (error as any).message || 'Invoice operation failed',
    })
    return
  }

  next(error)
}

function requireActorId(req: AuthenticatedRequest, res: Response): number | null {
  const userId = req.user?.id
  if (!userId || !Number.isSafeInteger(userId) || userId <= 0) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
    })
    return null
  }
  return userId
}

export async function listInvoicesController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = listInvoicesSchema.parse(req.query)
    const result = await invoiceService.listInvoices(input)

    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getInvoiceByIdController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const invoice = await invoiceService.getInvoiceById(id)
    res.status(200).json({
      success: true,
      data: invoice,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function createInvoiceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = requireActorId(req, res)
    if (!userId) return

    const input = createInvoiceSchema.parse(req.body)
    const invoice = await invoiceService.createInvoice(input, userId)
    res.status(201).json({
      success: true,
      message: 'Invoice created successfully',
      data: invoice,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateInvoiceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = requireActorId(req, res)
    if (!userId) return

    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const input = updateInvoiceSchema.parse(req.body)
    const updated = await invoiceService.updateInvoice(id, input, userId)
    res.status(200).json({
      success: true,
      message: 'Invoice updated successfully',
      data: updated,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function deleteInvoiceController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = requireActorId(req, res)
    if (!userId) return

    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const result = await invoiceService.deleteInvoice(id, userId)
    res.status(200).json({
      success: true,
      message: result.message,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function listInvoicePaymentsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = listInvoicePaymentsSchema.parse(req.query)
    const result = await invoiceService.listInvoicePayments(input)
    res.status(200).json({
      success: true,
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function deleteInvoicePaymentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = requireActorId(req, res)
    if (!userId) return

    const paymentId = parseInt(String(req.params.paymentId), 10)
    if (isNaN(paymentId) || paymentId <= 0) {
      res.status(400).json({ success: false, message: 'Invalid payment ID' })
      return
    }

    const result = await invoiceService.deleteInvoicePayment(paymentId, userId)
    res.status(200).json({
      success: true,
      message: 'Payment reversed and invoice balance updated',
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function recordPaymentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = requireActorId(req, res)
    if (!userId) return

    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const input = recordPaymentSchema.parse(req.body)
    const payment = await invoiceService.recordInvoicePayment(id, input, userId)
    res.status(201).json({
      success: true,
      message: 'Payment recorded and synced with finance successfully',
      data: payment,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getInvoiceSettingsController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await invoiceService.getInvoiceSettings()
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json({
      success: true,
      data: settings,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getNextInvoiceNumberController(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invoiceNumber = await invoiceService.previewNextInvoiceNumber()
    res.status(200).json({
      success: true,
      data: { invoiceNumber },
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getSupportedCurrenciesController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const includeDisabled = String(req.query.includeDisabled || '').toLowerCase() === 'true'
    const data = await invoiceService.getSupportedCurrencies({ includeDisabled })
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json({
      success: true,
      data,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateInvoiceSettingsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = requireActorId(req, res)
    if (!userId) return

    const input = updateInvoiceSettingsSchema.parse(req.body)
    const settings = await invoiceService.updateInvoiceSettings(input, userId)
    res.status(200).json({
      success: true,
      message: 'Invoice settings updated successfully',
      data: settings,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function downloadInvoicePdfController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const { buffer, filename } = await invoiceService.generateInvoicePdf(id)

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
    res.status(200).send(buffer)
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function sendInvoiceEmailController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const input = sendInvoiceEmailSchema.parse(req.body)
    const result = await invoiceService.sendInvoiceEmail(id, input)

    res.status(200).json({
      success: true,
      message: 'Invoice email dispatch processed',
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function sendInvoiceWhatsAppController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = parseInt(String(req.params.id), 10)
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ success: false, message: 'Invalid invoice ID' })
      return
    }

    const input = sendInvoiceWhatsAppSchema.parse(req.body)
    const result = await invoiceService.sendInvoiceWhatsApp(id, input)

    res.status(200).json({
      success: true,
      message: 'Invoice WhatsApp payload prepared',
      data: result,
    })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function downloadCustomerReportPdfController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL'
    const status = (
      ['ALL', 'OPEN', 'OVERDUE', 'SETTLED'].includes(rawStatus) ? rawStatus : 'ALL'
    ) as 'ALL' | 'OPEN' | 'OVERDUE' | 'SETTLED'

    const { buffer, filename } = await invoiceService.generateCustomerReportPdf({
      search,
      status,
    })

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.status(200).send(buffer)
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function downloadGstReportPdfController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const currency = typeof req.query.currency === 'string' ? req.query.currency : undefined
    const search = typeof req.query.search === 'string' ? req.query.search : undefined
    const rawSlab = typeof req.query.slab === 'string' ? req.query.slab.trim() : 'ALL'
    const parsedSlab = rawSlab && rawSlab.toUpperCase() !== 'ALL' ? Number(rawSlab) : NaN
    const slab: number | 'ALL' = Number.isFinite(parsedSlab) ? parsedSlab : 'ALL'

    const { buffer, filename } = await invoiceService.generateGstReportPdf({
      currency,
      slab,
      search,
    })

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.status(200).send(buffer)
  } catch (error) {
    handleError(error, res, next)
  }
}
