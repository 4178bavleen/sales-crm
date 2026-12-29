import type { Response, NextFunction } from 'express'
import type { AuthenticatedRequest } from '../auth/auth.middleware.js'
import { dashboardOverviewQuerySchema } from './dashboard.validation.js'
import { getHrmsDashboardOverview } from './dashboard.service.js'

export async function getDashboardOverviewController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = dashboardOverviewQuerySchema.parse(req.query)
    const data = await getHrmsDashboardOverview(query)
    res.status(200).json({
      success: true,
      data,
    })
  } catch (err) {
    next(err)
  }
}
