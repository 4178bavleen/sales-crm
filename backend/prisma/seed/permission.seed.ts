import { PrismaClient } from '../../src/generated/prisma/client.js'
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const roles = [
  { name: 'ADMIN', description: 'Full system administration' },
  { name: 'SALES_MANAGER', description: 'Sales team management' },
  { name: 'SALES_EMPLOYEE', description: 'Sales operations' },
  { name: 'REPORT_VIEWER', description: 'Read-only reporting access' },
]

const permissions = [
  ['users.view', 'View users'],
  ['users.create', 'Create users'],
  ['users.edit', 'Edit users'],
  ['users.delete', 'Delete users'],
  ['permissions.view', 'View roles and permissions'],
  ['permissions.manage', 'Manage roles and permissions'],
  ['roles.view', 'View roles and permissions'],
  ['roles.manage', 'Manage roles and permissions'],
  ['leads.view', 'View leads'],
  ['leads.create', 'Create leads'],
  ['leads.edit', 'Edit leads'],
  ['leads.delete', 'Delete leads'],
  ['leads.import', 'Import leads'],
  ['leads.export', 'Export leads'],
  ['deals.view', 'View deals and pipelines'],
  ['deals.create', 'Create deals'],
  ['deals.edit', 'Edit deals'],
  ['deals.delete', 'Delete deals'],
  ['deals.move', 'Move deals between stages'],
  ['contacts.view', 'View contacts'],
  ['contacts.create', 'Create contacts'],
  ['contacts.edit', 'Edit contacts'],
  ['contacts.delete', 'Delete contacts'],
  ['tasks.view', 'View tasks'],
  ['tasks.viewAll', 'View team task progress and all employee tasks'],
  ['tasks.create', 'Create tasks'],
  ['tasks.edit', 'Edit tasks'],
  ['tasks.delete', 'Delete tasks'],
  ['follow_ups.view', 'View follow-ups'],
  ['follow_ups.viewAll', 'View all team follow-ups'],
  ['follow_ups.create', 'Create follow-ups'],
  ['follow_ups.edit', 'Reschedule, complete, and update follow-ups'],
  ['follow_ups.delete', 'Delete follow-ups'],
  ['daily_calls.view', 'View daily calls'],
  ['daily_calls.viewAll', 'View all team daily calls'],
  ['daily_calls.create', 'Log daily calls'],
  ['activities.view', 'View activities'],
  ['activities.create', 'Create activities'],
  ['targets.view', 'View sales targets'],
  ['targets.create', 'Create sales targets'],
  ['targets.edit', 'Edit sales targets'],
  ['targets.delete', 'Delete sales targets'],
  ['meetings.view', 'View meetings'],
  ['meetings.create', 'Create meetings'],
  ['meetings.edit', 'Edit meetings'],
  ['meetings.delete', 'Delete meetings'],
  ['reports.view', 'View reports'],
  ['reports.export', 'Export reports'],
  ['products_services.view', 'View products and services'],
  ['products_services.create', 'Create products and services'],
  ['products_services.edit', 'Edit products and services'],
  ['products_services.delete', 'Delete products and services'],
  ['proposals.view', 'View customer proposals'],
  ['proposals.create', 'Create customer proposals'],
  ['proposals.edit', 'Edit customer proposals'],
  ['proposals.delete', 'Delete customer proposals'],
  ['proposals.approve', 'Approve customer proposals before sending'],
  ['proposals.send', 'Send customer proposals'],
  ['attendance.view', 'View own attendance record'],
  ['attendance.viewAll', 'View attendance records of all employees'],
  ['attendance.tracking', 'View live team attendance tracking'],
  ['attendance.monthly', 'View monthly attendance matrix'],
  ['attendance.report', 'View and export attendance reports'],
  ['attendance.create', 'Create attendance records'],
  ['attendance.edit', 'Edit attendance records'],
  ['attendance.delete', 'Delete attendance records'],
  ['attendance.manage', 'Full attendance management (view, create, edit and delete)'],
  ['offer_letters.view', 'View offer letters'],
  ['offer_letters.create', 'Create and generate offer letters'],
  ['offer_letters.edit', 'Edit offer letters and update status'],
  ['offer_letters.delete', 'Delete offer letters'],
  ['offer_letters.issue', 'Issue offer letters'],
  ['salary_slips.view', 'View salary slips'],
  ['salary_slips.view_own', 'View own monthly salary tracker and issued salary slips'],
  ['salary_slips.create', 'Create and generate salary slips'],
  ['salary_slips.edit', 'Edit salary slips and update status'],
  ['salary_slips.delete', 'Delete salary slips'],
  ['salary_slips.issue', 'Issue and mark salary slips paid'],
  ['employee_documents.view', 'View own employee documents'],
  ['employee_documents.create', 'Upload employee documents'],
  ['employee_documents.edit', 'Edit employee document metadata or files'],
  ['employee_documents.verify', 'Verify or reject employee documents'],
  ['employee_documents.delete', 'Delete employee documents'],
  ['employee_documents.manage', 'Manage and view documents for all employees'],
  ['calendar.view', 'View company calendar, holidays, and events'],
  ['calendar.manage', 'Create, edit, and delete company holidays and calendar events'],
  ['messages.view', 'View direct messages'],
  ['messages.send', 'Send direct messages and replies to team members'],
]

export async function seedPermissions() {
  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    })
  }

  for (const [code, description] of permissions) {
    await prisma.permission.upsert({
      where: { code },
      update: { description },
      create: { code, description },
    })
  }

  const admin = await prisma.role.findUnique({
    where: { name: 'ADMIN' },
    select: { id: true },
  })

  if (!admin) {
    throw new Error('ADMIN role not found after seed')
  }

  const allPermissions = await prisma.permission.findMany({
    select: { id: true },
  })

  await prisma.rolePermission.createMany({
    data: allPermissions.map((permission) => ({
      roleId: admin.id,
      permissionId: permission.id,
    })),
    skipDuplicates: true,
  })

  const salesManager = await prisma.role.findUnique({
    where: { name: 'SALES_MANAGER' },
    select: { id: true },
  })

  if (salesManager) {
    const managerPerms = await prisma.permission.findMany({
      where: {
        code: {
          in: [
            'tasks.view',
            'tasks.viewAll',
            'tasks.create',
            'tasks.edit',
            'tasks.delete',
            'follow_ups.view',
            'follow_ups.viewAll',
            'follow_ups.create',
            'follow_ups.edit',
            'follow_ups.delete',
            'daily_calls.view',
            'daily_calls.viewAll',
            'daily_calls.create',
            'activities.view',
            'activities.create',
            'targets.view',
            'targets.create',
            'targets.edit',
            'targets.delete',
            'meetings.view',
            'meetings.create',
            'meetings.edit',
            'meetings.delete',
            'reports.view',
            'reports.export',
            'products_services.view',
            'products_services.create',
            'products_services.edit',
            'attendance.view',
            'attendance.viewAll',
            'attendance.tracking',
            'attendance.monthly',
            'attendance.report',
            'attendance.create',
            'attendance.edit',
            'attendance.delete',
            'attendance.manage',
            'salary_slips.view_own',
            'calendar.view',
            'messages.view',
            'messages.send',
          ],
        },
      },
      select: { id: true },
    })

    await prisma.rolePermission.createMany({
      data: managerPerms.map((p) => ({
        roleId: salesManager.id,
        permissionId: p.id,
      })),
      skipDuplicates: true,
    })
  }

  const salesEmployee = await prisma.role.findUnique({
    where: { name: 'SALES_EMPLOYEE' },
    select: { id: true },
  })

  if (salesEmployee) {
    const empPerms = await prisma.permission.findMany({
      where: {
        code: {
          in: [
            'tasks.view',
            'tasks.create',
            'tasks.edit',
            'tasks.delete',
            'follow_ups.view',
            'follow_ups.create',
            'follow_ups.edit',
            'follow_ups.delete',
            'daily_calls.view',
            'daily_calls.create',
            'activities.view',
            'activities.create',
            'targets.view',
            'meetings.view',
            'meetings.create',
            'meetings.edit',
            'products_services.view',
            'attendance.view',
            'employee_documents.view',
            'employee_documents.create',
            'salary_slips.view_own',
            'calendar.view',
            'messages.view',
            'messages.send',
          ],
        },
      },
      select: { id: true },
    })

    await prisma.rolePermission.createMany({
      data: empPerms.map((p) => ({
        roleId: salesEmployee.id,
        permissionId: p.id,
      })),
      skipDuplicates: true,
    })
  }
}
