
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import path from 'node:path'
import { env } from './config/env.js'
import { prisma } from './config/database.js'
import { requestLogger } from './common/middleware/logger.middleware.js'
import { requestContextMiddleware } from './common/context/request-context.js'
import { notFoundMiddleware } from './common/middleware/not-found.middleware.js'
import { errorMiddleware } from './common/middleware/error.middleware.js'
import dealRoutes from "./modules/deals/deal.routes.js";
import authRoutes from './modules/auth/auth.routes.js'
import userRoutes from './modules/users/user.routes.js'
import userDetailRoutes from './modules/users/user-detail.routes.js'
import leadRoutes from './modules/leads/lead.routes.js'
import permissionRoutes from './modules/permission/permission.routes.js'
import taskRoutes from './modules/tasks/task.routes.js'
import contactRoutes from './modules/contacts/contact.routes.js'
import meetingRoutes from './modules/meetings/meeting.routes.js'
import targetRoutes from './modules/targets/target.routes.js'
import reportsRoutes from './modules/reports/reports.routes.js'
import productServiceRoutes from './modules/products-services/products-services.routes.js'
import notificationRoutes from './modules/notifications/notification.routes.js'
import customerRoutes from './modules/customers/customer.routes.js'
import activityRoutes from './modules/activities/activity.routes.js'
import auditRoutes from './modules/audit/audit.routes.js'
import documentRoutes from './modules/documents/document.routes.js'
import proposalRoutes from './modules/proposals/proposal.routes.js'
import emailSettingsRoutes from './modules/email/email.routes.js'
import whatsAppSettingsRoutes from './modules/whatsapp/whatsapp.routes.js'
import facebookSettingsRoutes from './modules/facebook/facebook.routes.js'
import securitySettingsRoutes from './modules/security/security.routes.js'
import facebookWebhookRoutes from './modules/facebook/webhook.routes.js'
import expenseRoutes from './modules/expenses/expense.routes.js'
import invoiceRoutes from './modules/invoices/invoice.routes.js'
import attendanceRoutes from './modules/attendance/attendance.routes.js'
import leaveRoutes from './modules/leaves/leave.routes.js'
import offerLetterRoutes from './modules/offer-letters/offer-letter.routes.js'
import salarySlipRoutes from './modules/salary-slips/salary-slip.routes.js'
import employeeDocumentRoutes from './modules/employee-documents/employee-document.routes.js'
import calendarRoutes from './modules/calendar/calendar.routes.js'
import followUpRoutes from './modules/follow-ups/follow-up.routes.js'
import dailyCallRoutes from './modules/daily-calls/daily-call.routes.js'
import messageRoutes from './modules/messages/message.routes.js'
import dashboardRoutes from './modules/dashboard/dashboard.routes.js'


const app = express()
app.set('trust proxy', true)
app.disable('x-powered-by')

app.use(requestContextMiddleware)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
)

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      if (!origin) return callback(null, true)

      // Allow configured FRONTEND_URL (normalize trailing slash)
      const normalizedFrontendUrl = env.FRONTEND_URL.replace(/\/+$/, '')
      if (origin.replace(/\/+$/, '') === normalizedFrontendUrl) return callback(null, true)

      // Allow any localhost/127.0.0.1 port in development (e.g. 5173, 5174, 3000)
      if (/^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) {
        return callback(null, true)
      }

      callback(new Error('Not allowed by CORS'))
    },
    credentials: true,
  }),
)

app.use(
  '/api/v1/webhooks/facebook',
  express.raw({
    type: 'application/json',
    limit: '15mb',
    verify: (req, _res, buf) => {
      (req as typeof req & { rawBody?: Buffer }).rawBody = buf
    },
  }),
)

app.use(express.json({ limit: '15mb' }))
app.use(express.urlencoded({ extended: true, limit: '15mb' }))
app.use(cookieParser())
const uploadsRoot = process.env.VERCEL ? '/tmp' : process.cwd()
app.use('/uploads', express.static(path.resolve(uploadsRoot, 'uploads')))
app.get('/uploads/employee-avatars/:filename', async (req, res, next) => {
  try {
    const filename = path.basename(req.params.filename || '')
    if (!filename) {
      res.status(404).end()
      return
    }
    const avatarPath = `/uploads/employee-avatars/${filename}`
    const profile = await prisma.employeeProfile.findFirst({
      where: { avatarPath },
      select: { avatarData: true, avatarMimeType: true },
    })
    if (!profile?.avatarData || profile.avatarData.length === 0) {
      next()
      return
    }
    res.setHeader('Content-Type', profile.avatarMimeType || 'image/jpeg')
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.status(200).send(Buffer.from(profile.avatarData))
  } catch (err) {
    next(err)
  }
})
app.get('/uploads/celebration-templates/:filename', async (req, res, next) => {
  try {
    const filename = path.basename(req.params.filename || '')
    if (!filename) {
      res.status(404).end()
      return
    }
    const imagePath = `/uploads/celebration-templates/${filename}`
    const tpl = await prisma.celebrationTemplate.findFirst({
      where: { imagePath },
      select: { imageData: true, imageMimeType: true },
    })
    if (!tpl?.imageData || tpl.imageData.length === 0) {
      next()
      return
    }
    res.setHeader('Content-Type', tpl.imageMimeType || 'image/png')
    res.setHeader('Cache-Control', 'public, max-age=86400')
    res.status(200).send(Buffer.from(tpl.imageData))
  } catch (err) {
    next(err)
  }
})
app.use(requestLogger)

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Sales CRM API is running',
    health: '/api/v1/health',
  })
})

app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Sales CRM API is running',
  })
})
app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/users', userDetailRoutes)
app.use('/api/v1/users', userRoutes)
app.use('/api/v1/leads', leadRoutes)
app.use('/api/v1/permissions', permissionRoutes)
app.use('/api/v1/tasks', taskRoutes)
app.use("/api/v1/deals", dealRoutes);
app.use('/api/v1/contacts', contactRoutes)
app.use('/api/v1/meetings', meetingRoutes)
app.use('/api/v1/targets', targetRoutes)
app.use('/api/v1/reports', reportsRoutes)
app.use('/api/v1/products-services', productServiceRoutes)
app.use('/api/v1/notifications', notificationRoutes)
app.use('/api/v1/customers', customerRoutes)
app.use('/api/v1/activities', activityRoutes)
app.use('/api/v1/audit-logs', auditRoutes)
app.use('/api/v1/documents', documentRoutes)
app.use('/api/v1/proposals', proposalRoutes)
app.use('/api/v1/settings/email', emailSettingsRoutes)
app.use('/api/v1/settings/whatsapp', whatsAppSettingsRoutes)
app.use('/api/v1/settings/facebook', facebookSettingsRoutes)
app.use('/api/v1/settings/security', securitySettingsRoutes)
app.use('/api/v1/webhooks/facebook', facebookWebhookRoutes)
app.use('/api/v1/expenses', expenseRoutes)
app.use('/api/v1/invoices', invoiceRoutes)
app.use('/api/v1/attendance', attendanceRoutes)
app.use('/api/v1/leaves', leaveRoutes)
app.use('/api/v1/offer-letters', offerLetterRoutes)
app.use('/api/v1/salary-slips', salarySlipRoutes)
app.use('/api/v1/employee-documents', employeeDocumentRoutes)
app.use('/api/v1/calendar', calendarRoutes)
app.use('/api/v1/follow-ups', followUpRoutes)
app.use('/api/v1/daily-calls', dailyCallRoutes)
app.use('/api/v1/messages', messageRoutes)
app.use('/api/v1/dashboard', dashboardRoutes)
app.use(notFoundMiddleware)
app.use(errorMiddleware)

export default app
