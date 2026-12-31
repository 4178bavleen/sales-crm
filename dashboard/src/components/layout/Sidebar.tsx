import { useState, useEffect, useMemo, useRef, useId } from "react";
import {
  Home,
  Users,
  Contact,
  UserRound,
  CheckSquare,
  TrendingUp,
  CalendarClock,
  CalendarDays,
  CalendarCheck2,
  CalendarOff,
  ScrollText,
  Banknote,
  Wallet,
  PhoneCall,
  MessageSquare,
  Calendar,
  PartyPopper,
  GitFork,
  GitBranch,
  Target,
  BarChart3,
  FileText,
  FileCheck,
  FileCheck2,
  UserCog,
  ShieldCheck,
  Package,
  Percent,
  Bell,
  Shield,
  CreditCard,
  Receipt,
  Settings as SettingsIcon,
  SlidersHorizontal,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { signOut } from "../../lib/auth";
import { useSession } from "../../lib/useSession";
import { useNotifications } from "../../context/NotificationContext";
import { roleLabel } from "../../lib/users";
import { hasPermission } from "../auth/ProtectedRoute";
import Avatar from "../ui/Avatar";

interface NavItem {
  name: string;
  path: string;
  icon: LucideIcon;
  aliases?: string[];
  adminOnly?: boolean;
  hideForAdmin?: boolean;
  permission?: string | string[];
  subGroup?: string;
}

interface NavSection {
  key: string;
  title: string;
  hideHeading?: boolean;
  items: NavItem[];
}

const COLLAPSED_STORAGE_KEY = "salesflow.sidebar.collapsed";

const navSections: NavSection[] = [
  {
    key: "overview",
    title: "Overview",
    hideHeading: true,
    items: [
      { name: "Dashboard", path: "/dashboard", icon: Home, adminOnly: true },
      {
        name: "Calendar",
        path: "/calendar",
        icon: Calendar,
        permission: ["calendar.view", "tasks.view", "meetings.view"],
      },
      { name: "Messages", path: "/messages", icon: MessageSquare, permission: "messages.view" },
      { name: "Tasks", path: "/tasks", icon: CheckSquare, permission: "tasks.view" },
      {
        name: "Tasks Progress",
        path: "/tasks/progress",
        icon: TrendingUp,
        aliases: ["/tasks-progress", "/task-progress"],
        permission: "tasks.viewAll",
      },
    ],
  },
  {
    key: "sales",
    title: "Sales",
    items: [
      { name: "Leads", path: "/leads", icon: Users, permission: "leads.view" },
      { name: "Follow-ups", path: "/follow-ups", icon: CalendarClock, permission: "follow_ups.view" },
      { name: "Meetings", path: "/meetings", icon: CalendarDays, permission: "meetings.view" },
      { name: "Daily Calls", path: "/daily-calls", icon: PhoneCall, permission: "daily_calls.view" },
      { name: "Deals & Pipeline", path: "/deals", icon: GitFork, permission: "deals.view" },
      {
        name: "Products & Services",
        path: "/products-services",
        icon: Package,
        aliases: [
          "/product-services",
          "/product-service",
          "/productservices",
          "/products",
          "/product",
          "/services",
        ],
        permission: "products_services.view",
      },
      { name: "Sales Targets", path: "/targets", icon: Target, permission: "targets.view" },
      { name: "Sales Reports", path: "/reports", icon: BarChart3, permission: "reports.view" },
    ],
  },
  {
    key: "crm",
    title: "CRM",
    items: [
      { name: "Contacts", path: "/contacts", icon: Contact, permission: "contacts.view" },
      {
        name: "Customers",
        path: "/customers",
        icon: UserRound,
        permission: ["deals.view", "contacts.view", "leads.view"],
      },
      { name: "Proposals", path: "/proposals", icon: FileCheck, permission: "proposals.view" },
    ],
  },
  {
    key: "finance",
    title: "Finance",
    items: [
      {
        name: "Invoices",
        path: "/invoices",
        icon: Receipt,
        aliases: ["/invoice", "/invoices/new"],
        permission: "invoices.view",
      },
      {
        name: "Payments",
        path: "/payments",
        icon: Wallet,
        permission: "invoices.view",
      },
      {
        name: "Manage GST",
        path: "/manage-gst",
        icon: Percent,
        aliases: ["/gst-slabs", "/gst-slab", "/finance/gst-slabs"],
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
      {
        name: "Invoice Report",
        path: "/invoice-report",
        icon: BarChart3,
        aliases: ["/invoices/report"],
        permission: "invoices.view",
        subGroup: "Reports",
      },
      {
        name: "Payment Report",
        path: "/payment-report",
        icon: BarChart3,
        aliases: ["/payments/report"],
        permission: "invoices.view",
        subGroup: "Reports",
      },
      {
        name: "Customer Report",
        path: "/customer-report",
        icon: GitBranch,
        aliases: ["/customer-ledger", "/payments/customer-ledger", "/customer-ledgers", "/payments/customer-report"],
        permission: "invoices.view",
        subGroup: "Reports",
      },
      {
        name: "Payment Ledger Report",
        path: "/payment-ledger-report",
        icon: ScrollText,
        aliases: ["/payment-ledger", "/payments/ledger", "/ledger-report", "/payments/ledger-report", "/ledger"],
        permission: "invoices.view",
        subGroup: "Reports",
      },
    ],
  },
  {
    key: "hrms",
    title: "HRMS & Payroll",
    items: [
      {
        name: "Attendance",
        path: "/attendance",
        icon: CalendarCheck2,
        aliases: ["/employee-attendance", "/attendance-management"],
        permission: [
          "attendance.view",
          "attendance.viewAll",
          "attendance.tracking",
          "attendance.monthly",
          "attendance.report",
          "attendance.manage",
          "attendance.create",
          "attendance.edit",
          "attendance.delete",
        ],
      },
      {
        name: "Leave Tracker",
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
        name: "Offer Letters",
        path: "/offer-letters",
        icon: ScrollText,
        aliases: ["/offer-letter", "/hrms/offer-letters"],
        permission: "offer_letters.view",
      },
      {
        name: "Payroll & Salary Slips",
        path: "/salary-slips",
        icon: Banknote,
        aliases: ["/payroll", "/salary-slip", "/hrms/salary-slips"],
        permission: "salary_slips.view",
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
    key: "greetings",
    title: "Manage Greetings",
    items: [
      {
        name: "Greetings & Templates",
        path: "/greetings",
        icon: PartyPopper,
        aliases: ["/manage-greetings", "/wish-studio", "/greetings/studio"],
        permission: ["calendar.view", "calendar.manage"],
      },
    ],
  },
  {
    key: "management",
    title: "Management",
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

function loadCollapsedSections(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export default function Sidebar({
  mobileOpen = false,
  onMobileClose,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const session = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { unreadCount, unreadMessagesCount } = useNotifications();
  const isAdminUser = session?.user?.role?.toUpperCase() === "ADMIN";

  const [navFilter, setNavFilter] = useState("");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(
    loadCollapsedSections
  );
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const waveGradId = useId();

  const visibleSections = useMemo(() => {
    const query = navFilter.trim().toLowerCase();
    return navSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          const allowed =
            !(item.hideForAdmin && isAdminUser) &&
            hasPermission(item.permission, item.adminOnly);
          if (!allowed) return false;
          if (!query) return true;
          return (
            item.name.toLowerCase().includes(query) ||
            section.title.toLowerCase().includes(query) ||
            (item.subGroup && item.subGroup.toLowerCase().includes(query))
          );
        }),
      }))
      .filter((section) => section.items.length > 0);
  }, [isAdminUser, navFilter]);

  const toggleSection = (key: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  useEffect(() => {
    onMobileClose?.();
  }, [location.pathname, onMobileClose]);

  useEffect(() => {
    if (!mobileOpen && !profileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileMenuOpen(false);
        onMobileClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, profileMenuOpen, onMobileClose]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [profileMenuOpen]);

  const userName = session?.user.name ?? "User";
  const userRole = session?.user.role ? roleLabel(session.user.role) : "Member";
  const isFiltering = navFilter.trim().length > 0;

  const renderSidebarBody = (isMini: boolean) => (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#07163b] via-[#040f2c] to-[#040b1e] text-white">
      {/* Subtle Atmospheric Ambient Glow & Bottom Flowing Blue Swoosh */}
      <div
        className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-blue-500/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-16 -left-12 h-72 w-72 rounded-full bg-[#1d61e7]/25 blur-3xl"
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 260 220"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-full opacity-55 select-none"
      >
        <defs>
          <linearGradient id={waveGradId} x1="0" y1="220" x2="220" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1d61e7" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#07163b" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 110 C 48 165, 130 140, 210 220 L 0 220 Z"
          fill={`url(#${waveGradId})`}
        />
        <path
          d="M0 155 C 65 190, 118 165, 165 220 L 0 220 Z"
          fill="#2563eb"
          fillOpacity="0.18"
        />
      </svg>

      {/* Top Brand Header */}
      <div
        className={`relative z-10 flex h-16 shrink-0 items-center ${
          isMini ? "justify-center px-2" : "justify-between gap-2 px-4"
        }`}
      >
        <NavLink
          to="/"
          onClick={onMobileClose}
          title="Vibrantick Infotech Solutions"
          className="flex min-w-0 items-center gap-2.5 group"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white p-0.5 ring-2 ring-sky-400/30 shadow-md shadow-blue-950/60 transition-transform duration-150 group-hover:scale-105">
            <img
              src="/logo/vib_logo.jpeg"
              alt="Vibrantick Infotech Solutions"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          {!isMini && (
            <div className="min-w-0 leading-none">
              <p className="truncate text-[15px] font-bold tracking-tight text-white">
                Vibrantick
              </p>
              <p className="truncate text-[8.5px] font-semibold uppercase tracking-[0.17em] text-sky-400 mt-0.5">
                INFOTECH SOLUTIONS
              </p>
            </div>
          )}
        </NavLink>

        {/* Desktop Collapse Button («) */}
        {!isMini && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-300 transition hover:border-white/30 hover:bg-white/15 hover:text-white lg:inline-flex cursor-pointer"
          >
            <ChevronsLeft size={14} />
          </button>
        )}

        {/* Mobile Close Button (X) */}
        <button
          type="button"
          aria-label="Close menu"
          onClick={onMobileClose}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-300 hover:bg-white/15 hover:text-white lg:hidden transition cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Expand Toggle Row when Collapsed */}
      {isMini && onToggleCollapse && (
        <div className="relative z-10 flex justify-center pb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-300 transition hover:border-white/30 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <ChevronsRight size={14} />
          </button>
        </div>
      )}

      {/* Quick Jump Filter (Expanded Sidebar) */}
      {!isMini && (
        <div className="relative z-10 shrink-0 px-3.5 pt-1 pb-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 py-2 transition-all focus-within:border-sky-400/50 focus-within:bg-white/[0.1] focus-within:ring-2 focus-within:ring-sky-400/15">
            <Search size={14} className="shrink-0 text-slate-400" />
            <input
              type="text"
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
              placeholder="Quick jump..."
              aria-label="Filter navigation menu"
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-400/80 outline-none"
            />
            {navFilter && (
              <button
                type="button"
                onClick={() => setNavFilter("")}
                aria-label="Clear menu filter"
                className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Sections */}
      <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-1.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/10">
        {visibleSections.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs font-medium text-slate-400">No matching pages</p>
          </div>
        ) : (
          <div className={isMini ? "space-y-1" : "space-y-5"}>
            {visibleSections.map((section) => {
              const isCollapsed =
                !isMini && !isFiltering && !section.hideHeading && !!collapsedSections[section.key];
              const sectionBadgeCount =
                section.key === "overview"
                  ? unreadMessagesCount
                  : section.key === "management"
                  ? unreadCount
                  : 0;

              return (
                <div key={section.key}>
                  {!section.hideHeading &&
                    (isMini ? (
                      <div className="mx-2.5 my-2.5 border-t border-white/10" aria-hidden="true" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleSection(section.key)}
                        aria-expanded={!isCollapsed}
                        className="group mb-2 flex w-full items-center justify-between px-3 py-0.5 text-left cursor-pointer"
                      >
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.13em] text-slate-400/85 transition-colors group-hover:text-slate-200">
                          {section.title}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {isCollapsed && sectionBadgeCount > 0 && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white leading-none ${
                                section.key === "management" ? "bg-rose-500" : "bg-[#2575fc]"
                              }`}
                            >
                              {sectionBadgeCount > 99 ? "99+" : sectionBadgeCount}
                            </span>
                          )}
                          {!isFiltering && (
                            <ChevronDown
                              size={12}
                              className={`text-slate-400 transition-all duration-150 ${
                                isCollapsed
                                  ? "-rotate-90 opacity-85"
                                  : "rotate-0 opacity-0 group-hover:opacity-85"
                              }`}
                            />
                          )}
                        </div>
                      </button>
                    ))}

              {!isCollapsed && (() => {
                const renderNavItem = (item: NavItem) => {
                  const { name, path, icon: Icon, aliases } = item;
                  const aliasActive =
                    !!aliases &&
                    aliases.some(
                      (a) =>
                        location.pathname === a ||
                        location.pathname.startsWith(a + "/")
                    );

                  const itemUnreadCount =
                    name === "Notifications"
                      ? unreadCount
                      : name === "Messages"
                      ? unreadMessagesCount
                      : 0;

                  return (
                    <NavLink
                      key={path}
                      to={path}
                      end={
                        path === "/" ||
                        path === "/tasks" ||
                        path === "/payments" ||
                        path === "/offer-letters" ||
                        path === "/salary-slips"
                      }
                      onClick={onMobileClose}
                      title={isMini ? name : undefined}
                      className={({ isActive }) => {
                        const active = isActive || aliasActive;
                        return `group relative flex items-center ${
                          isMini ? "justify-center px-2 py-2.5" : "gap-3 px-3.5 py-2.5"
                        } rounded-xl text-[13.5px] transition-all duration-150 ${
                          active
                            ? "bg-gradient-to-r from-[#2678ff] via-[#1b5fe6] to-[#1142b5] text-white font-semibold shadow-[0_10px_24px_-6px_rgba(37,117,252,0.7)] ring-1 ring-inset ring-white/20"
                            : "text-slate-200/90 font-medium hover:bg-white/[0.08] hover:text-white"
                        }`;
                      }}
                    >
                      {({ isActive }) => {
                        const active = isActive || aliasActive;
                        return (
                          <>
                            <Icon
                              size={18}
                              strokeWidth={active ? 2.1 : 1.8}
                              className={`shrink-0 transition-colors ${
                                active
                                  ? "text-white"
                                  : "text-slate-300/80 group-hover:text-white"
                              }`}
                            />

                            {!isMini && <span className="truncate">{name}</span>}

                            {!isMini && itemUnreadCount > 0 && (
                              <span
                                className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none text-white ${
                                  name === "Notifications" ? "bg-rose-500" : "bg-[#2575fc]"
                                }`}
                              >
                                {itemUnreadCount > 99 ? "99+" : itemUnreadCount}
                              </span>
                            )}

                            {isMini && itemUnreadCount > 0 && (
                              <span
                                className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ring-[#07163b] ${
                                  name === "Notifications" ? "bg-rose-500" : "bg-sky-400"
                                }`}
                              />
                            )}
                          </>
                        );
                      }}
                    </NavLink>
                  );
                };

                const primaryItems = section.items.filter((i) => !i.subGroup);
                const subGroupOrder: string[] = [];
                const subGroups = new Map<string, NavItem[]>();
                for (const item of section.items) {
                  if (!item.subGroup) continue;
                  if (!subGroups.has(item.subGroup)) {
                    subGroupOrder.push(item.subGroup);
                    subGroups.set(item.subGroup, []);
                  }
                  subGroups.get(item.subGroup)!.push(item);
                }

                return (
                  <div className="space-y-1">
                    {primaryItems.map(renderNavItem)}

                    {subGroupOrder.map((groupTitle) => {
                      const groupItems = subGroups.get(groupTitle) ?? [];
                      const groupKey = `${section.key}:${groupTitle.toLowerCase()}`;
                      const isGroupCollapsed =
                        !isMini && !isFiltering && !!collapsedSections[groupKey];

                      if (isMini) {
                        return groupItems.map(renderNavItem);
                      }

                      return (
                        <div key={groupKey} className="pt-2">
                          <button
                            type="button"
                            onClick={() => toggleSection(groupKey)}
                            aria-expanded={!isGroupCollapsed}
                            className="group mb-1 flex w-full items-center justify-between px-3.5 py-1 text-left cursor-pointer"
                          >
                            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400/80 transition-colors group-hover:text-slate-200">
                              {groupTitle}
                            </span>
                            {!isFiltering && (
                              <ChevronDown
                                size={12}
                                className={`text-slate-400 transition-transform duration-150 ${
                                  isGroupCollapsed ? "-rotate-90" : "rotate-0"
                                }`}
                              />
                            )}
                          </button>

                          {!isGroupCollapsed && (
                            <div className="ml-2 space-y-1 border-l border-white/10 pl-2">
                              {groupItems.map(renderNavItem)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          );
        })}
          </div>
        )}
      </nav>

      {/* Bottom Frosted Profile Card */}
      <div ref={profileRef} className="relative z-20 shrink-0 p-3">
        {profileMenuOpen && (
          <div
            className={`absolute bottom-full mb-2 overflow-hidden rounded-xl border border-slate-200/90 bg-white py-1.5 text-slate-700 shadow-2xl ${
              isMini ? "left-2 w-48" : "left-3 right-3"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                onMobileClose?.();
                navigate("/profile");
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <UserRound size={14} className="text-[#1d61e7]" />
              My Profile
            </button>
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                onMobileClose?.();
                navigate("/login", { replace: true });
                signOut();
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <LogOut size={14} />
              Sign Out
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((prev) => !prev)}
          title={isMini ? `${userName} (${userRole})` : undefined}
          aria-expanded={profileMenuOpen}
          className={`flex w-full items-center ${
            isMini ? "justify-center p-2" : "gap-3 px-3 py-2.5"
          } rounded-2xl border border-white/[0.12] bg-[#0a1a3f]/80 backdrop-blur-md text-left shadow-lg shadow-black/25 transition-all duration-150 hover:border-sky-400/35 hover:bg-[#0e2352]/85 cursor-pointer`}
        >
          <Avatar
            name={userName}
            seed={session?.user.id ?? 0}
            src={session?.user.avatarPath}
            size={34}
            className="shrink-0 ring-2 ring-white/15"
          />

          {!isMini && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white leading-tight">
                  {userName}
                </p>
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-300/80 mt-0.5 leading-tight">
                  {userRole}
                </p>
              </div>
              <ChevronDown
                size={15}
                className={`shrink-0 text-slate-300/80 transition-transform duration-150 ${
                  profileMenuOpen ? "rotate-180" : ""
                }`}
              />
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Sidebar Navigation"
        className={`fixed inset-y-0 left-0 z-40 hidden print:hidden lg:flex transition-[width] duration-200 ${
          collapsed ? "w-[76px]" : "w-64"
        }`}
      >
        {renderSidebarBody(collapsed)}
      </aside>

      <div className={`fixed inset-0 z-50 lg:hidden print:hidden ${mobileOpen ? "" : "pointer-events-none"}`}>
        <button
          type="button"
          aria-label="Close sidebar overlay"
          onClick={onMobileClose}
          className={`absolute inset-0 bg-slate-950/55 backdrop-blur-[1px] transition-opacity duration-200 ${mobileOpen ? "opacity-100" : "opacity-0"}`}
        />
        <aside
          aria-label="Mobile Sidebar Navigation"
          className={`absolute inset-y-0 left-0 flex w-[min(17.5rem,calc(100vw-1.5rem))] shadow-2xl transition-transform duration-200 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          {renderSidebarBody(false)}
        </aside>
      </div>
    </>
  );
}
