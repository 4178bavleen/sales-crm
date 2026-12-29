import { z } from 'zod'

export const DASHBOARD_PERIODS = ['today', 'last_7_days', 'this_month', 'all'] as const
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number]

export const dashboardOverviewQuerySchema = z.object({
  period: z.enum(DASHBOARD_PERIODS).optional().default('this_month'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
    .optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
})

export type DashboardOverviewQuery = z.infer<typeof dashboardOverviewQuerySchema>
