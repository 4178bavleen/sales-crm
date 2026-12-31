import { useCallback, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Sidebar from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import RequireAuth from "./components/auth/RequireAuth";
import { NotificationProvider } from "./context/NotificationContext";
import Dashboard from "./pages/dashboard/Dashboard";
import Leads from "./pages/leads/Leads";
import Contacts from "./pages/contacts/Contacts";
import Customers from "./pages/customers/Customers";
import Deals from "./pages/deals/Deals";
import ProductsServices from "./pages/products-services/ProductsServices";
import Tasks from "./pages/tasks/Tasks";
import TasksProgress from "./pages/tasks/TasksProgress";
import FollowUps from "./pages/follow-ups/FollowUps";
import DailyCalls from "./pages/daily-calls/DailyCalls";
import Meetings from "./pages/meetings/Meetings";
import Targets from "./pages/targets/Targets";
import Reports from "./pages/reports/Reports";
import Calendar from "./pages/calendar/Calendar";
import ManageGreetings from "./pages/calendar/ManageGreetings";
import Profile from "./pages/profile/Profile";
import Employees from "./pages/users/Users";
import EmployeeDetails from "./pages/users/EmployeeDetails";
import Attendance from "./pages/attendance/Attendance";
import Leaves from "./pages/leaves/Leaves";
import OfferLetters from "./pages/offer-letters/OfferLetters";
import GenerateOfferLetter from "./pages/offer-letters/GenerateOfferLetter";
import SalarySlips from "./pages/salary-slips/SalarySlips";
import AddSalarySlip from "./pages/salary-slips/AddSalarySlip";
import MyPayroll from "./pages/salary-slips/MyPayroll";
import RolesAndPermissions from "./pages/permissions/RolesAndPermissions";
import Notifications from "./pages/notifications/Notifications";
import Messages from "./pages/messages/Messages";
import AuditLogs from "./pages/audit-logs/AuditLogs";
import Documents from "./pages/documents/Documents";
import EmployeeDocuments from "./pages/employee-documents/EmployeeDocuments";
import Proposals from "./pages/proposals/Proposals";
import Settings from "./pages/settings/Settings";
import Expenses from "./pages/expenses/Expenses";
import InvoicesList from "./pages/invoices/InvoicesList";
import InvoiceReportPage from "./pages/invoices/InvoiceReportPage";
import InvoiceForm from "./pages/invoices/InvoiceForm";
import InvoiceView from "./pages/invoices/InvoiceView";
import InvoiceSettings from "./pages/invoices/InvoiceSettings";
import Payments from "./pages/payments/Payments";
import PaymentReportPage from "./pages/payments/PaymentReportPage";
import PaymentLedgerPage from "./pages/payments/PaymentLedgerPage";
import CustomerLedgerPage from "./pages/payments/CustomerLedgerPage";
import GstSlabPage from "./pages/payments/GstSlabPage";
import FacebookOAuthCallback from "./pages/settings/FacebookOAuthCallback";
import Login from "./pages/login/Login";
import NotFound from "./pages/NotFound";
import ProtectedRoute, { hasPermission } from "./components/auth/ProtectedRoute";
import PwaPrompts from "./components/pwa/PwaPrompts";
import "./App.css";

function HomeRedirect() {
  if (hasPermission(undefined, true)) {
    return <Navigate to="/dashboard" replace />;
  }
  if (hasPermission(["calendar.view", "tasks.view", "meetings.view"])) {
    return <Navigate to="/calendar" replace />;
  }
  if (hasPermission("reports.view")) {
    return <Navigate to="/reports" replace />;
  }
  return <Navigate to="/profile" replace />;
}

const SIDEBAR_MINI_STORAGE_KEY = "salesflow.sidebar.mini";

function loadSidebarMini(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_MINI_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

/** The signed-in workspace: sidebar + topbar wrapped around the routed page. */
function AppShell() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(loadSidebarMini);
  const closeMobileSidebar = useCallback(() => setMobileSidebarOpen(false), []);
  const openMobileSidebar = useCallback(() => setMobileSidebarOpen(true), []);
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_MINI_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#f4f6f8] print:bg-white">
      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onMobileClose={closeMobileSidebar}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
      />

      <div
        className={`min-h-screen min-w-0 print:ml-0 flex flex-col transition-[margin] duration-200 ${
          sidebarCollapsed ? "lg:ml-[76px]" : "lg:ml-64"
        }`}
      >
        <Topbar onMenuClick={openMobileSidebar} />

        <main className="min-w-0 flex-1 p-4 md:p-6 lg:p-7 print:p-0">
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/dashboard" element={<ProtectedRoute adminOnly><Dashboard /></ProtectedRoute>} />
            <Route path="/leads" element={<ProtectedRoute permission="leads.view"><Leads /></ProtectedRoute>} />
            <Route path="/contacts" element={<ProtectedRoute permission="contacts.view"><Contacts /></ProtectedRoute>} />
            <Route path="/customers" element={<ProtectedRoute permission={["deals.view", "contacts.view", "leads.view"]}><Customers /></ProtectedRoute>} />
            <Route path="/proposals" element={<ProtectedRoute permission="proposals.view"><Proposals /></ProtectedRoute>} />
            <Route path="/customer-proposals" element={<ProtectedRoute permission="proposals.view"><Proposals /></ProtectedRoute>} />
            <Route path="/deals" element={<ProtectedRoute permission="deals.view"><Deals /></ProtectedRoute>} />
            <Route path="/products-services" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/product-services" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/product-service" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/productservices" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/products" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/product" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/services" element={<ProtectedRoute permission="products_services.view"><ProductsServices /></ProtectedRoute>} />
            <Route path="/follow-ups" element={<ProtectedRoute permission="follow_ups.view"><FollowUps /></ProtectedRoute>} />
            <Route path="/daily-calls" element={<ProtectedRoute permission="daily_calls.view"><DailyCalls /></ProtectedRoute>} />
            <Route path="/tasks" element={<ProtectedRoute permission="tasks.view"><Tasks /></ProtectedRoute>} />
            <Route path="/tasks/progress" element={<ProtectedRoute permission="tasks.viewAll"><TasksProgress /></ProtectedRoute>} />
            <Route path="/tasks-progress" element={<ProtectedRoute permission="tasks.viewAll"><TasksProgress /></ProtectedRoute>} />
            <Route path="/task-progress" element={<ProtectedRoute permission="tasks.viewAll"><TasksProgress /></ProtectedRoute>} />
            <Route path="/meetings" element={<ProtectedRoute permission="meetings.view"><Meetings /></ProtectedRoute>} />
            <Route path="/targets" element={<ProtectedRoute permission="targets.view"><Targets /></ProtectedRoute>} />
            <Route path="/reports" element={<ProtectedRoute permission="reports.view"><Reports /></ProtectedRoute>} />
            <Route path="/calendar" element={<ProtectedRoute permission={["calendar.view", "tasks.view", "meetings.view"]}><Calendar /></ProtectedRoute>} />
            <Route path="/greetings" element={<ProtectedRoute permission={["calendar.view", "calendar.manage"]}><ManageGreetings /></ProtectedRoute>} />
            <Route path="/manage-greetings" element={<ProtectedRoute permission={["calendar.view", "calendar.manage"]}><ManageGreetings /></ProtectedRoute>} />
            <Route path="/greetings/studio" element={<ProtectedRoute permission={["calendar.view", "calendar.manage"]}><ManageGreetings /></ProtectedRoute>} />
            <Route path="/wish-studio" element={<ProtectedRoute permission={["calendar.view", "calendar.manage"]}><ManageGreetings /></ProtectedRoute>} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/messages" element={<ProtectedRoute permission="messages.view"><Messages /></ProtectedRoute>} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/audit-logs" element={<ProtectedRoute adminOnly><AuditLogs /></ProtectedRoute>} />
            <Route path="/documents" element={<ProtectedRoute permission="documents.view"><Documents /></ProtectedRoute>} />
            <Route path="/employees" element={<ProtectedRoute permission="users.view"><Employees /></ProtectedRoute>} />
            <Route path="/employees/new" element={<ProtectedRoute adminOnly><EmployeeDetails /></ProtectedRoute>} />
            <Route path="/employees/:id" element={<EmployeeDetails />} />
            <Route path="/employee-management" element={<ProtectedRoute permission="users.view"><Employees /></ProtectedRoute>} />
            <Route path="/users" element={<ProtectedRoute permission="users.view"><Employees /></ProtectedRoute>} />
            <Route path="/users/new" element={<ProtectedRoute adminOnly><EmployeeDetails /></ProtectedRoute>} />
            <Route path="/users/:id" element={<EmployeeDetails />} />
            <Route path="/user-management" element={<ProtectedRoute permission="users.view"><Employees /></ProtectedRoute>} />
            <Route path="/attendance" element={<ProtectedRoute permission={["attendance.view", "attendance.viewAll", "attendance.tracking", "attendance.monthly", "attendance.report", "attendance.manage", "attendance.create", "attendance.edit", "attendance.delete"]}><Attendance /></ProtectedRoute>} />
            <Route path="/employee-attendance" element={<ProtectedRoute permission={["attendance.view", "attendance.viewAll", "attendance.tracking", "attendance.monthly", "attendance.report", "attendance.manage", "attendance.create", "attendance.edit", "attendance.delete"]}><Attendance /></ProtectedRoute>} />
            <Route path="/attendance-management" element={<ProtectedRoute permission={["attendance.view", "attendance.viewAll", "attendance.tracking", "attendance.monthly", "attendance.report", "attendance.manage", "attendance.create", "attendance.edit", "attendance.delete"]}><Attendance /></ProtectedRoute>} />
            <Route path="/leaves" element={<ProtectedRoute permission="leave.view"><Leaves /></ProtectedRoute>} />
            <Route path="/leave-management" element={<ProtectedRoute permission="leave.view"><Leaves /></ProtectedRoute>} />
            <Route path="/my-leaves" element={<ProtectedRoute permission="leave.view"><Leaves /></ProtectedRoute>} />
            <Route path="/employee-documents" element={<ProtectedRoute permission={["employee_documents.view", "employee_documents.manage"]}><EmployeeDocuments /></ProtectedRoute>} />
            <Route path="/hr-documents" element={<ProtectedRoute permission={["employee_documents.view", "employee_documents.manage"]}><EmployeeDocuments /></ProtectedRoute>} />
            <Route path="/hrms/documents" element={<ProtectedRoute permission={["employee_documents.view", "employee_documents.manage"]}><EmployeeDocuments /></ProtectedRoute>} />
            <Route path="/offer-letters" element={<ProtectedRoute permission="offer_letters.view"><OfferLetters /></ProtectedRoute>} />
            <Route path="/offer-letter" element={<ProtectedRoute permission="offer_letters.view"><OfferLetters /></ProtectedRoute>} />
            <Route path="/hrms/offer-letters" element={<ProtectedRoute permission="offer_letters.view"><OfferLetters /></ProtectedRoute>} />
            <Route path="/offer-letters/new" element={<ProtectedRoute permission="offer_letters.create"><GenerateOfferLetter /></ProtectedRoute>} />
            <Route path="/offer-letters/:id/edit" element={<ProtectedRoute permission="offer_letters.edit"><GenerateOfferLetter /></ProtectedRoute>} />
            <Route path="/salary-slips" element={<ProtectedRoute permission="salary_slips.view"><SalarySlips /></ProtectedRoute>} />
            <Route path="/payroll" element={<ProtectedRoute permission="salary_slips.view"><SalarySlips /></ProtectedRoute>} />
            <Route path="/salary-slip" element={<ProtectedRoute permission="salary_slips.view"><SalarySlips /></ProtectedRoute>} />
            <Route path="/hrms/salary-slips" element={<ProtectedRoute permission="salary_slips.view"><SalarySlips /></ProtectedRoute>} />
            <Route path="/my-payroll" element={<ProtectedRoute permission={["salary_slips.view_own", "salary_slips.view"]}><MyPayroll /></ProtectedRoute>} />
            <Route path="/my-salary" element={<ProtectedRoute permission={["salary_slips.view_own", "salary_slips.view"]}><MyPayroll /></ProtectedRoute>} />
            <Route path="/salary-slips/new" element={<ProtectedRoute permission="salary_slips.create"><AddSalarySlip /></ProtectedRoute>} />
            <Route path="/salary-slips/:id/edit" element={<ProtectedRoute permission="salary_slips.edit"><AddSalarySlip /></ProtectedRoute>} />
            <Route path="/permissions" element={<ProtectedRoute permission={["roles.view", "permissions.view"]}><RolesAndPermissions /></ProtectedRoute>} />
            <Route path="/roles-permissions" element={<ProtectedRoute permission={["roles.view", "permissions.view"]}><RolesAndPermissions /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute adminOnly><Settings /></ProtectedRoute>} />
            <Route path="/expenses" element={<ProtectedRoute permission="expenses.view"><Expenses /></ProtectedRoute>} />
            <Route path="/expense" element={<ProtectedRoute permission="expenses.view"><Expenses /></ProtectedRoute>} />
            <Route path="/expense-management" element={<ProtectedRoute permission="expenses.view"><Expenses /></ProtectedRoute>} />
            <Route path="/invoices" element={<ProtectedRoute permission="invoices.view"><InvoicesList /></ProtectedRoute>} />
            <Route path="/invoice" element={<ProtectedRoute permission="invoices.view"><InvoicesList /></ProtectedRoute>} />
            <Route path="/invoice-report" element={<ProtectedRoute permission="invoices.view"><InvoiceReportPage /></ProtectedRoute>} />
            <Route path="/invoices/report" element={<ProtectedRoute permission="invoices.view"><InvoiceReportPage /></ProtectedRoute>} />
            <Route path="/invoices/new" element={<ProtectedRoute permission={["invoices.create", "invoices.edit"]}><InvoiceForm /></ProtectedRoute>} />
            <Route path="/invoices/settings" element={<ProtectedRoute adminOnly permission="invoices.settings"><InvoiceSettings /></ProtectedRoute>} />
            <Route path="/invoices/:id" element={<ProtectedRoute permission="invoices.view"><InvoiceView /></ProtectedRoute>} />
            <Route path="/invoices/:id/edit" element={<ProtectedRoute permission="invoices.edit"><InvoiceForm /></ProtectedRoute>} />
            <Route path="/payments" element={<ProtectedRoute permission="invoices.view"><Payments /></ProtectedRoute>} />
            <Route path="/payment-ledger-report" element={<ProtectedRoute permission="invoices.view"><PaymentLedgerPage /></ProtectedRoute>} />
            <Route path="/payment-ledger" element={<ProtectedRoute permission="invoices.view"><PaymentLedgerPage /></ProtectedRoute>} />
            <Route path="/payments/ledger" element={<ProtectedRoute permission="invoices.view"><PaymentLedgerPage /></ProtectedRoute>} />
            <Route path="/customer-report" element={<ProtectedRoute permission="invoices.view"><CustomerLedgerPage /></ProtectedRoute>} />
            <Route path="/payments/customer-report" element={<ProtectedRoute permission="invoices.view"><CustomerLedgerPage /></ProtectedRoute>} />
            <Route path="/customer-ledger" element={<ProtectedRoute permission="invoices.view"><CustomerLedgerPage /></ProtectedRoute>} />
            <Route path="/payments/customer-ledger" element={<ProtectedRoute permission="invoices.view"><CustomerLedgerPage /></ProtectedRoute>} />
            <Route path="/customer-ledgers" element={<ProtectedRoute permission="invoices.view"><CustomerLedgerPage /></ProtectedRoute>} />
            <Route path="/payment-report" element={<ProtectedRoute permission="invoices.view"><PaymentReportPage /></ProtectedRoute>} />
            <Route path="/payments/report" element={<ProtectedRoute permission="invoices.view"><PaymentReportPage /></ProtectedRoute>} />
            <Route path="/ledger-report" element={<ProtectedRoute permission="invoices.view"><PaymentLedgerPage /></ProtectedRoute>} />
            <Route path="/payments/ledger-report" element={<ProtectedRoute permission="invoices.view"><PaymentLedgerPage /></ProtectedRoute>} />
            <Route path="/ledger" element={<ProtectedRoute permission="invoices.view"><PaymentLedgerPage /></ProtectedRoute>} />
            <Route path="/manage-gst" element={<ProtectedRoute permission="invoices.view"><GstSlabPage /></ProtectedRoute>} />
            <Route path="/gst-slabs" element={<ProtectedRoute permission="invoices.view"><GstSlabPage /></ProtectedRoute>} />
            <Route path="/gst-slab" element={<ProtectedRoute permission="invoices.view"><GstSlabPage /></ProtectedRoute>} />
            <Route path="/settings/facebook/callback" element={<ProtectedRoute adminOnly><FacebookOAuthCallback /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Routes>
        {/* Full-bleed, outside the shell: there is no signed-in user yet. */}
        <Route path="/login" element={<Login />} />

        {/* Everything else requires a session. */}
        <Route
          path="*"
          element={
            <RequireAuth>
              <NotificationProvider>
                <AppShell />
              </NotificationProvider>
            </RequireAuth>
          }
        />
      </Routes>
      <PwaPrompts />
    </>
  );
}
