import type { NextFunction, Response } from 'express'
import multer from 'multer'
import { ZodError } from 'zod'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import {
  createDocumentRequirement,
  createEmployeeDocument,
  deleteDocumentRequirement,
  deleteEmployeeDocument,
  EmployeeDocumentError,
  getEmployeeChecklist,
  getEmployeeDocumentFile,
  getEmployeeDocumentOptions,
  getEmployeeDocumentSummary,
  listDocumentRequirements,
  listEmployeeDocuments,
  updateDocumentRequirement,
  updateEmployeeDocument,
  verifyEmployeeDocument,
  type EmployeeDocActor,
} from './employee-document.service.js'
import {
  createDocumentRequirementSchema,
  createEmployeeDocumentSchema,
  employeeDocumentFilterSchema,
  employeeDocumentIdSchema,
  updateDocumentRequirementSchema,
  updateEmployeeDocumentSchema,
  verifyEmployeeDocumentSchema,
} from './employee-document.validation.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
})

export const uploadEmployeeDocumentFile = upload.single('file')

function getActor(req: AuthenticatedRequest): EmployeeDocActor {
  if (!req.user) {
    throw new EmployeeDocumentError('Authentication required', 401)
  }
  return {
    id: req.user.id,
    roleName: req.user.role,
    permissions: req.user.permissions ?? [],
  }
}

function handleError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    })
    return
  }

  if (error instanceof multer.MulterError) {
    res.status(400).json({
      success: false,
      message:
        error.code === 'LIMIT_FILE_SIZE'
          ? 'File size must be 10 MB or less'
          : error.message,
    })
    return
  }

  if (error instanceof EmployeeDocumentError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    })
    return
  }

  next(error)
}

export async function getEmployeeDocumentOptionsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await getEmployeeDocumentOptions(getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getEmployeeDocumentSummaryController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await getEmployeeDocumentSummary(getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function getEmployeeChecklistController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const targetUserId = req.query.userId
      ? employeeDocumentIdSchema.parse(req.query.userId)
      : undefined
    const data = await getEmployeeChecklist(getActor(req), targetUserId)
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function listEmployeeDocumentsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const filters = employeeDocumentFilterSchema.parse(req.query)
    const data = await listEmployeeDocuments(filters, getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function createEmployeeDocumentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = createEmployeeDocumentSchema.parse(req.body)
    const data = await createEmployeeDocument(payload, req.file, getActor(req))
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateEmployeeDocumentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = employeeDocumentIdSchema.parse(req.params.id)
    const payload = updateEmployeeDocumentSchema.parse(req.body)
    const data = await updateEmployeeDocument(id, payload, req.file, getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function verifyEmployeeDocumentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = employeeDocumentIdSchema.parse(req.params.id)
    const payload = verifyEmployeeDocumentSchema.parse(req.body)
    const data = await verifyEmployeeDocument(
      id,
      payload.status,
      payload.rejectionReason,
      getActor(req),
    )
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function downloadEmployeeDocumentFileController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = employeeDocumentIdSchema.parse(req.params.id)
    const { buffer, filename, mimeType } = await getEmployeeDocumentFile(id, getActor(req))
    const disposition = req.query.inline === 'true' ? 'inline' : 'attachment'
    const safeFilename = filename.replace(/["\r\n]/g, '_')
    res.setHeader('Content-Type', mimeType)
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`)
    res.status(200).send(buffer)
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function deleteEmployeeDocumentController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = employeeDocumentIdSchema.parse(req.params.id)
    const data = await deleteEmployeeDocument(id, getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function listDocumentRequirementsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const includeInactive = req.query.includeInactive === 'true'
    const actor = getActor(req)
    const data = await listDocumentRequirements(
      includeInactive &&
        (actor.roleName === 'ADMIN' || actor.permissions.includes('employee_documents.manage')),
    )
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function createDocumentRequirementController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const payload = createDocumentRequirementSchema.parse(req.body)
    const data = await createDocumentRequirement(payload, getActor(req))
    res.status(201).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function updateDocumentRequirementController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = employeeDocumentIdSchema.parse(req.params.id)
    const payload = updateDocumentRequirementSchema.parse(req.body)
    const data = await updateDocumentRequirement(id, payload, getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}

export async function deleteDocumentRequirementController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = employeeDocumentIdSchema.parse(req.params.id)
    const data = await deleteDocumentRequirement(id, getActor(req))
    res.status(200).json({ success: true, data })
  } catch (error) {
    handleError(error, res, next)
  }
}
