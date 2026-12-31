import {
  Home,
  Users,
  Contact,
  UserRound,
  FileCheck,
  CheckSquare,
  TrendingUp,
  CalendarDays,
  Calendar,
  CalendarClock,
  PhoneCall,
  GitFork,
  GitBranch,
  Target,
  BarChart3,
  FileText,
  FileCheck2,
  ScrollText,
  FilePlus2,
  Banknote,
  Wallet,
  UserCog,
  ShieldCheck,
  Shield,
  Package,
  Percent,
  Bell,
  CreditCard,
  Receipt,
  CalendarCheck2,
  CalendarOff,
  MessageSquare,
  PartyPopper,
  Settings as SettingsIcon,
} from "lucide-react";
import { request } from "./api";
import { ENDPOINTS } from "./endpoints";
import { getSession } from "./auth";
import { hasPermission } from "../components/auth/ProtectedRoute";
import type {
  GlobalSearchResults,
  SearchLeadResult,
  SearchCustomerResult,
  SearchDealResult,
  SearchContactResult,
  SearchTaskResult,
  SearchMeetingResult,
  SearchDocumentResult,
  SearchProductResult,
  SearchUserResult,
  SearchTargetResult,
  SystemPageItem,
} from "../types/search";

export const SYSTEM_PAGES: SystemPageItem[] = [
  { name: "Dashboard", path: "/", icon: Home, tags: ["home", "dashboard", "overview", "kpi", "analytics", "stats", "metrics"] },
  { name: "Leads", path: "/leads", icon: Users, tags: ["leads", "prospects", "pipeline", "inquiries", "sales leads", "new leads", "sources"], permission: "leads.view" },
  { name: "Follow-ups", path: "/follow-ups", icon: CalendarClock, tags: ["follow-ups", "followups", "scheduled calls", "pipeline follow-up", "reminders", "callbacks", "tasks"], permission: "follow_ups.view" },
  { name: "Contacts", path: "/contacts", icon: Contact, tags: ["contacts", "people", "clients", "directory", "phonebook", "address book", "emails"], permission: "contacts.view" },
  { name: "Customers", path: "/customers", icon: UserRound, tags: ["customers", "clients", "accounts", "organizations", "buyers", "companies"], permission: ["deals.view", "contacts.view", "leads.view"] },
  { name: "Customer Proposals", path: "/proposals", icon: FileCheck, tags: ["proposals", "customer proposals", "quotes", "quotations", "pricing", "bids", "estimates", "contracts"], permission: "proposals.view" },
  { name: "Deals & Pipeline", path: "/deals", icon: GitFork, tags: ["deals", "pipeline", "opportunities", "sales", "revenue", "stages", "forecast", "proposals"], permission: "deals.view" },
  { name: "Daily Calls", path: "/daily-calls", icon: PhoneCall, tags: ["daily calls", "calls", "phone", "telephony", "webphone", "outreach", "dialer", "call logs"], permission: "daily_calls.view" },
  { name: "Tasks", path: "/tasks", icon: CheckSquare, tags: ["tasks", "todos", "action items", "to-do list", "assignments", "deadlines", "pending"], permission: "tasks.view" },
  { name: "Tasks Progress", path: "/tasks/progress", icon: TrendingUp, tags: ["tasks progress", "task summary", "team tasks", "overdue tasks", "task velocity", "workload", "manager"], permission: "tasks.viewAll" },
  { name: "Meetings", path: "/meetings", icon: CalendarDays, tags: ["meetings", "demos", "calls", "calendar", "appointments", "conferences", "schedule"], permission: "meetings.view" },
  { name: "Calendar", path: "/calendar", icon: Calendar, tags: ["calendar", "holidays", "public holidays", "company events", "schedule", "events", "agenda", "month view", "timetable", "planner"], permission: ["calendar.view", "tasks.view", "meetings.view"] },
  { name: "Manage Greetings", path: "/greetings", icon: PartyPopper, tags: ["greetings", "manage greetings", "birthday", "anniversary", "wish card", "templates", "celebrations"], permission: ["calendar.view", "calendar.manage"] },
  { name: "Products & Services", path: "/products-services", icon: Package, tags: ["products", "services", "catalog", "pricing", "inventory", "packages", "offerings", "rate card", "sku"], permission: "products_services.view" },
  { name: "Sales Targets", path: "/targets", icon: Target, tags: ["targets", "goals", "quotas", "sales targets", "revenue quota", "attainment", "performance", "forecast"], permission: "targets.view" },
  { name: "Reports", path: "/reports", icon: BarChart3, tags: ["reports", "analytics", "charts", "performance", "metrics", "sales reports", "conversion", "trends"], permission: "reports.view" },
  { name: "Documents", path: "/documents", icon: FileText, tags: ["documents", "files", "contracts", "proposals", "agreements", "attachments", "vault", "docs", "versions"], permission: "documents.view" },
  { name: "Invoices", path: "/invoices", icon: Receipt, tags: ["invoices", "invoice", "billing", "bill", "tax", "gst", "receipts", "payments", "vibrantick"], permission: "invoices.view" },
  { name: "Invoice Report", path: "/invoice-report", icon: BarChart3, tags: ["invoice report", "billing report", "invoice analytics", "tax summary", "invoiced", "invoices"], permission: "invoices.view" },
  { name: "Payments", path: "/payments", icon: Wallet, tags: ["payments", "receivables", "pending receivables", "collections", "overdue"], permission: "invoices.view" },
  { name: "Payment Report", path: "/payment-report", icon: BarChart3, tags: ["payment report", "collections report", "aging", "overdue report", "payment analytics", "receivables aging"], permission: "invoices.view" },
  { name: "Payment Ledger Report", path: "/payment-ledger-report", icon: ScrollText, tags: ["payment ledger report", "payment ledger", "ledger report", "ledger", "transactions", "receipts", "utr", "invoice payments", "reverse payment"], permission: "invoices.view" },
  { name: "Customer Report", path: "/customer-report", icon: GitBranch, tags: ["customer report", "customer ledger", "client ledger", "ledger tree", "customer invoices", "account balance"], permission: "invoices.view" },
  { name: "Manage GST", path: "/manage-gst", icon: Percent, tags: ["gst", "manage gst", "gst slab", "cgst", "sgst", "igst", "tax report", "gst filing", "gst summary"], permission: "invoices.view" },
  { name: "Expense Management", path: "/expenses", icon: CreditCard, tags: ["expenses", "expense", "finance", "money", "received", "spent", "income", "transactions", "cashflow", "financial"], permission: "expenses.view" },
  { name: "Attendance", path: "/attendance", icon: CalendarCheck2, tags: ["attendance", "clock in", "check in", "presence", "leaves", "shifts"], permission: "attendance.view" },
  { name: "Leave Requests", path: "/leaves", icon: CalendarOff, tags: ["leaves", "time off", "vacation", "sick leave", "holiday", "leave balance"], permission: "leave.view" },
  { name: "Employee Documents", path: "/employee-documents", icon: FileCheck2, tags: ["employee documents", "kyc", "aadhar", "aadhaar", "pan", "resume", "onboarding documents", "verification", "hrms"], permission: ["employee_documents.view", "employee_documents.manage"] },
  { name: "All Offer Letters", path: "/offer-letters", icon: ScrollText, tags: ["offer letter", "offer letters", "all offer letters", "offer letters", "employee offer", "intern offer", "promotion", "salary revision", "hrms"], permission: "offer_letters.view" },
  { name: "Generate Offer Letter", path: "/offer-letters/new", icon: FilePlus2, tags: ["generate offer letter", "add offer letter", "create offer letter", "offer letters", "intern offer", "employee offer", "hrms"], permission: "offer_letters.create" },
  { name: "Payroll & Salary Slips", path: "/salary-slips", icon: Banknote, tags: ["payroll management", "payroll", "salary slip", "salary slips", "all salary slips", "payslip", "pay stub", "hrms"], permission: "salary_slips.view" },
  { name: "My Payroll", path: "/my-payroll", icon: Wallet, tags: ["my payroll", "my salary", "salary tracker", "lwp", "payslip", "earnings", "deductions", "hrms"], hideForAdmin: true, permission: ["salary_slips.view_own", "salary_slips.view"] },
  { name: "Add Salary Slip", path: "/salary-slips/new", icon: FilePlus2, tags: ["add salary slip", "generate salary slip", "create salary slip", "payslip", "payroll", "hrms"], permission: "salary_slips.create" },
  { name: "Employee Management", path: "/employees", icon: UserCog, tags: ["users", "team", "members", "staff", "employees", "user management", "employee management", "accounts", "reps", "admin"], permission: "users.view" },
  { name: "Roles & Permissions", path: "/permissions", icon: ShieldCheck, tags: ["permissions", "roles", "access", "security", "privileges", "rbac", "authorization"], permission: ["roles.view", "permissions.view"] },
  { name: "Audit Logs", path: "/audit-logs", icon: Shield, tags: ["audit logs", "audit", "system activity", "logs", "security logs", "compliance", "history", "actions", "events"], adminOnly: true },
  { name: "Messages", path: "/messages", icon: MessageSquare, tags: ["messages", "chat", "dm", "direct message", "team chat", "inbox"], permission: "messages.view" },
  { name: "Notifications", path: "/notifications", icon: Bell, tags: ["notifications", "alerts", "inbox", "reminders", "unread notifications", "activity feed"] },
  { name: "Settings", path: "/settings", icon: SettingsIcon, tags: ["settings", "smtp", "email", "mail", "configuration", "email alerts", "admin settings", "server"], adminOnly: true },
  { name: "Profile", path: "/profile", icon: UserRound, tags: ["profile", "settings", "account", "my profile", "user settings", "password", "preferences"] },
];

export function matchSystemPages(query: string, limit = 6): SystemPageItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const isAdminUser = getSession()?.user?.role?.toUpperCase() === "ADMIN";

  return SYSTEM_PAGES.filter(
    (p) =>
      !(p.hideForAdmin && isAdminUser) &&
      hasPermission(p.permission, p.adminOnly) &&
      (p.name.toLowerCase().includes(q) || p.tags.some((t) => t.includes(q)))
  ).slice(0, limit);
}

export async function executeGlobalSearch(
  query: string,
  limit = 4
): Promise<GlobalSearchResults> {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      leads: [],
      customers: [],
      deals: [],
      contacts: [],
      tasks: [],
      meetings: [],
      documents: [],
      products: [],
      users: [],
      targets: [],
      pages: [],
    };
  }

  const token = getSession()?.token;
  const encoded = encodeURIComponent(trimmed);

  const [
    leadsRes,
    customersRes,
    contactsRes,
    dealsRes,
    tasksRes,
    meetingsRes,
    documentsRes,
    productsRes,
    usersRes,
    targetsRes,
  ] = await Promise.allSettled([
    request<{ leads: SearchLeadResult[] }>(
      `${ENDPOINTS.leads.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ customers: SearchCustomerResult[] }>(
      `${ENDPOINTS.customers.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ contacts: SearchContactResult[] }>(
      `${ENDPOINTS.contacts.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ items: SearchDealResult[] }>(
      `${ENDPOINTS.deals.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ items: SearchTaskResult[] }>(
      `${ENDPOINTS.tasks.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ meetings: SearchMeetingResult[] }>(
      `${ENDPOINTS.meetings.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ items: SearchDocumentResult[] }>(
      `${ENDPOINTS.documents.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ items: SearchProductResult[] }>(
      `${ENDPOINTS.productsServices.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ users: SearchUserResult[] }>(
      `${ENDPOINTS.users.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
    request<{ items: SearchTargetResult[] }>(
      `${ENDPOINTS.targets.list}?search=${encoded}&limit=${limit}`,
      { method: "GET", token }
    ),
  ]);

  return {
    leads: leadsRes.status === "fulfilled" ? leadsRes.value.leads || [] : [],
    customers: customersRes.status === "fulfilled" ? customersRes.value.customers || [] : [],
    contacts: contactsRes.status === "fulfilled" ? contactsRes.value.contacts || [] : [],
    deals: dealsRes.status === "fulfilled" ? dealsRes.value.items || [] : [],
    tasks: tasksRes.status === "fulfilled" ? tasksRes.value.items || [] : [],
    meetings: meetingsRes.status === "fulfilled" ? meetingsRes.value.meetings || [] : [],
    documents: documentsRes.status === "fulfilled" ? documentsRes.value.items || [] : [],
    products: productsRes.status === "fulfilled" ? productsRes.value.items || [] : [],
    users: usersRes.status === "fulfilled" ? usersRes.value.users || [] : [],
    targets: targetsRes.status === "fulfilled" ? targetsRes.value.items || [] : [],
    pages: matchSystemPages(trimmed, limit),
  };
}
