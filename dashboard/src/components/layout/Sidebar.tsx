import { useState, useEffect } from "react";
import {
  Home,
  Users,
  Contact,
  UserRound,
  CheckSquare,
  CalendarClock,
  CalendarDays,
  CalendarCheck2,
  CalendarOff,
  ScrollText,
  Banknote,
  Wallet,
  PhoneCall,
  Calendar,
  GitFork,
  Target,
  BarChart3,
  FileText,
  FileCheck,
  FileCheck2,
  UserCog,
  ShieldCheck,
  Package,
  Bell,
  Shield,
  CreditCard,
  Receipt,
  Settings as SettingsIcon,
  SlidersHorizontal,
  ChevronDown,
  X,
  type LucideIcon,
} from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useSession } from "../../lib/useSession";
import { useNotifications } from "../../context/NotificationContext";
import { hasPermission } from "../auth/ProtectedRoute";
import Avatar from "../ui/Avatar";

interface NavItem {
  name: string;
  path: string;
  icon: LucideIcon;
  aliases?: string[];
  /** When true, the item is only shown to users with the ADMIN role. */
  adminOnly?: boolean;
  /** When true, the item is hidden for ADMIN role (employee self-service only). */
  hideForAdmin?: boolean;
  /** Dynamic permission code or codes required to view this item */
  permission?: string | string[];
}

interface NavSection {
  key: string;
  title: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    key: "overview",
    title: "OVERVIEW",
    items: [
      { name: "Dashboard", path: "/dashboard", icon: Home, adminOnly: true },
      { name: "Calendar", path: "/calendar", icon: Calendar, permission: ["calendar.view", "tasks.view", "meetings.view"] },
      { name: "Tasks", path: "/tasks", icon: CheckSquare, permission: "tasks.view" },
      { name: "Meetings", path: "/meetings", icon: CalendarDays, permission: "meetings.view" },
      { name: "Daily Calls", path: "/daily-calls", icon: PhoneCall, permission: "daily_calls.view" },
    ],
  },
  {
    key: "sales",
    title: "SALES",
    items: [
      { name: "Leads", path: "/leads", icon: Users, permission: "leads.view" },
      { name: "Follow-ups", path: "/follow-ups", icon: CalendarClock, permission: "follow_ups.view" },
      { name: "Deals & Pipeline", path: "/deals", icon: GitFork, permission: "deals.view" },
      {
        name: "Products & Services",
        path: "/products-services",
        icon: Package,
        aliases: ["/product-services", "/product-service", "/productservices", "/products", "/product", "/services"],
        permission: "products_services.view",
      },
      { name: "Sales Targets", path: "/targets", icon: Target, permission: "targets.view" },
      { name: "Reports", path: "/reports", icon: BarChart3, permission: "reports.view" },
    ],
  },
  {
    key: "crm",
    title: "CRM",
    items: [
      { name: "Contacts", path: "/contacts", icon: Contact, permission: "contacts.view" },
      { name: "Customers", path: "/customers", icon: UserRound, permission: ["deals.view", "contacts.view", "leads.view"] },
      { name: "Proposals", path: "/proposals", icon: FileCheck, permission: "proposals.view" },
    ],
  },
  {
    key: "finance",
    title: "FINANCE",
    items: [
      {
        name: "Invoices",
        path: "/invoices",
        icon: Receipt,
        aliases: ["/invoice", "/invoices/new"],
        permission: "invoices.view",
      },
      {
        name: "Invoice Settings",
        path: "/invoices/settings",
        icon: SlidersHorizontal,
        adminOnly: true,
        permission: "invoices.settings",
      },
      {
        name: "Expense Management",
        path: "/expenses",
        icon: CreditCard,
        aliases: ["/expense", "/expense-management"],
        permission: "expenses.view",
      },
    ],
  },
  {
    key: "hrms",
    title: "HRMS",
    items: [
      {
        name: "Attendance",
        path: "/attendance",
        icon: CalendarCheck2,
        aliases: ["/employee-attendance", "/attendance-management"],
        permission: [
          "attendance.view",
          "attendance.viewAll",
          "attendance.manage",
          "attendance.create",
          "attendance.edit",
          "attendance.delete",
        ],
      },
      {
        name: "Leave Requests",
        path: "/leaves",
        icon: CalendarOff,
        aliases: ["/leave-management", "/leaves-management", "/my-leaves"],
        permission: "leave.view",
      },
      {
        name: "Employee Documents",
        path: "/employee-documents",
        icon: FileCheck2,
        aliases: ["/hr-documents", "/hrms/documents"],
        permission: ["employee_documents.view", "employee_documents.manage"],
      },
      {
        name: "My Payroll",
        path: "/my-payroll",
        icon: Wallet,
        aliases: ["/my-salary"],
        hideForAdmin: true,
        permission: ["salary_slips.view_own", "salary_slips.view"],
      },
    ],
  },
  {
    key: "offer-letters",
    title: " OFFER LETTERS",
    items: [
      {
        name: "All Offer Letters",
        path: "/offer-letters",
        icon: ScrollText,
        aliases: ["/offer-letter", "/hrms/offer-letters"],
        permission: "offer_letters.view",
      },
    ],
  },
  {
    key: "salary-slips",
    title: "PAYROLL MANAGEMENT",
    items: [
      {
        name: "Payroll & Salary Slips",
        path: "/salary-slips",
        icon: Banknote,
        aliases: ["/payroll", "/salary-slip", "/hrms/salary-slips"],
        permission: "salary_slips.view",
      },
    ],
  },
  {
    key: "management",
    title: "MANAGEMENT",
    items: [
      {
        name: "Employee Management",
        path: "/employees",
        icon: UserCog,
        aliases: ["/user-management", "/employee-management", "/users"],
        permission: "users.view",
      },
      {
        name: "Permissions",
      
        path: "/permissions",
        icon: ShieldCheck,
        aliases: ["/roles-permissions"],
        permission: ["roles.view", "permissions.view"],
      },
      { name: "Audit Logs", path: "/audit-logs", icon: Shield, adminOnly: true },
      { name: "Documents", path: "/documents", icon: FileText, permission: "documents.view" },
      { name: "Notifications", path: "/notifications", icon: Bell },
      { name: "Settings", path: "/settings", icon: SettingsIcon, adminOnly: true },
    ],
  },
];

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export default function Sidebar({ mobileOpen = false, onMobileClose }: SidebarProps) {
  const session = useSession();
  const location = useLocation();
  const { unreadCount } = useNotifications();

  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("sidebar_collapsed_sections");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const toggleSection = (key: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem("sidebar_collapsed_sections", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Automatically expand a collapsed section if the user navigates into one of its routes or aliases
  useEffect(() => {
    const currentPath = location.pathname;
    const activeSection = navSections.find((sec) =>
      sec.items.some((item) => {
        if (item.path === "/") return currentPath === "/";
        if (currentPath === item.path || currentPath.startsWith(item.path + "/")) return true;
        if (item.aliases?.some((a) => currentPath === a || currentPath.startsWith(a + "/"))) return true;
        return false;
      })
    );

    if (activeSection) {
      setCollapsedSections((prev) => {
        // If already open, return the same state reference to avoid re-render cycles
        if (!prev[activeSection.key]) return prev;
        const next = { ...prev, [activeSection.key]: false };
        try {
          localStorage.setItem("sidebar_collapsed_sections", JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  }, [location.pathname]);

  useEffect(() => {
    onMobileClose?.();
  }, [location.pathname, onMobileClose]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onMobileClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onMobileClose]);

  const userName = session?.user.name ?? "Gabriel Deora";
  const userRole = session?.user.role ?? "Admin";

  const sidebarContent = (
    <>
      {/* Brand Header */}
      <div className="flex h-[72px] shrink-0 items-center justify-between gap-3 px-5">
        <NavLink to="/" className="flex min-w-0 items-center gap-3" onClick={onMobileClose}>
          <img
            src="/logo/vib_logo.jpeg"
            alt="Vibrantick Infotech Solutions"
            className="h-11 w-11 shrink-0 rounded-full object-cover bg-white ring-2 ring-white/15"
          />
          <div className="flex flex-col min-w-0">
            <span className="truncate text-base font-bold text-white tracking-tight leading-tight">
              Vibrantick
            </span>
            <span className="truncate text-[9px] font-semibold text-sky-400 tracking-[0.2em] uppercase">
              INFOTECH SOLUTIONS
            </span>
          </div>
        </NavLink>
        <button
          type="button"
          aria-label="Close menu"
          onClick={onMobileClose}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-3 py-4 [&::-webkit-scrollbar]:hidden">
        {navSections.map((section) => {
          const isAdminUser = session?.user?.role?.toUpperCase() === "ADMIN";
          const visibleItems = section.items.filter(
            (item) =>
              !(item.hideForAdmin && isAdminUser) &&
              hasPermission(item.permission, item.adminOnly)
          );
          if (visibleItems.length === 0) return null;

          const isCollapsed = !!collapsedSections[section.key];
          const sectionId = `sidebar-section-${section.key}`;

          return (
            <div key={section.key} className="space-y-1">
              {/* Collapsible Section Header */}
              <button
                type="button"
                onClick={() => toggleSection(section.key)}
                aria-expanded={!isCollapsed}
                aria-controls={sectionId}
                className="group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[14px] font-bold tracking-[0.1em] text-slate-300 uppercase transition-all duration-150 hover:bg-white/[0.08] hover:text-white cursor-pointer select-none"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="truncate">{section.title}</span>
                  {/* Visual indicator / badge for unread notifications if management is collapsed */}
                  {isCollapsed && section.key === "management" && unreadCount > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white leading-none">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </div>

                <ChevronDown
                  size={18}
                  className={`shrink-0 text-slate-400 transition-transform duration-200 group-hover:text-white ${
                    isCollapsed ? "-rotate-90" : "rotate-0"
                  }`}
                />
              </button>

              {/* Collapsible Nav Links */}
              {!isCollapsed && (
                <div id={sectionId} className="space-y-1 pt-0.5">
                  {visibleItems.map(({ name, path, icon: Icon, aliases }) => {
                    const currentPath = location.pathname;
                    const isAliasActive =
                      aliases &&
                      aliases.some(
                        (a) => currentPath === a || currentPath.startsWith(a + "/")
                      );

                    return (
                      <NavLink
                        key={path}
                        to={path}
                        end={path === "/" || path === "/offer-letters" || path === "/salary-slips"}
                        onClick={onMobileClose}
                        className={({ isActive }) => {
                          const active = isActive || isAliasActive;
                          return `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-medium transition-all ${
                            active
                              ? "bg-[#1d61e7] text-white font-semibold shadow-sm shadow-blue-600/30"
                              : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                          }`;
                        }}
                      >
                        {({ isActive }) => {
                          const active = isActive || isAliasActive;
                          return (
                            <>
                              <Icon
                                size={18}
                                strokeWidth={active ? 2.2 : 1.8}
                                className={`shrink-0 ${
                                  active
                                    ? "text-white"
                                    : "text-slate-400 group-hover:text-white"
                                }`}
                              />

                              <span className="truncate">{name}</span>

                              {name === "Notifications" && unreadCount > 0 && (
                                <span className="ml-auto rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {unreadCount > 99 ? "99+" : unreadCount}
                                </span>
                              )}
                            </>
                          );
                        }}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Profile Card */}
      <div className="shrink-0 border-t border-slate-800/80 p-3">
        <NavLink
          to="/profile"
          onClick={onMobileClose}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl p-2 transition-colors ${
              isActive
                ? "bg-white/[0.1]"
                : "hover:bg-white/[0.06]"
            }`
          }
        >
          {/* Avatar */}
          <Avatar
            name={userName}
            seed={session?.user.id ?? 0}
            src={session?.user.avatarPath}
            size={36}
            className="ring-1 ring-white/15"
          />

          {/* User Information */}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {userName}
            </p>

            <p className="truncate text-xs text-slate-400">
              {userRole}
            </p>
          </div>
        </NavLink>
      </div>
    </>
  );

  return (
    <>
      <aside
        aria-label="Sidebar Navigation"
        className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-800/80 bg-[#0b1328] print:hidden lg:flex"
      >
        {sidebarContent}
      </aside>

      <div className={`fixed inset-0 z-50 lg:hidden print:hidden ${mobileOpen ? "" : "pointer-events-none"}`}>
        <button
          type="button"
          aria-label="Close sidebar overlay"
          onClick={onMobileClose}
          className={`absolute inset-0 bg-slate-950/50 transition-opacity duration-200 ${mobileOpen ? "opacity-100" : "opacity-0"}`}
        />
        <aside
          aria-label="Mobile Sidebar Navigation"
          className={`absolute inset-y-0 left-0 flex w-[min(18rem,calc(100vw-1.5rem))] flex-col border-r border-slate-800/80 bg-[#0b1328] shadow-2xl transition-transform duration-200 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  );
}
