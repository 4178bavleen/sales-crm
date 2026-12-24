import {
  Building2,
  CalendarDays,
  CircleDollarSign,
  CreditCard,
  Factory,
  Handshake,
  Layers,
  Mail,
  MapPin,
  Phone,
  Receipt,
  UserRound,
} from "lucide-react";
import type {
  CustomerColumn,
  CustomerCsvField,
  CustomerField,
} from "../types/customerUi";

export function formatCustomerDate(date: string) {
  if (!date) return "—";
  const d = new Date(date.includes("T") ? date : `${date}T12:00:00`);
  if (isNaN(d.getTime())) {
    const fallback = new Date(date);
    if (isNaN(fallback.getTime())) return "—";
    return fallback.toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return d.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Compact INR formatting for pipeline values (whole rupees). */
export function formatCurrency(value: number) {
  return value.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
}

/** Read-only fields shown in the customer detail dialog. */
export const customerDetailFields: CustomerField[] = [
  {
    label: "Industry",
    Icon: Factory,
    get: customer => customer.industry || "—",
  },
  {
    label: "Primary Contact",
    Icon: UserRound,
    get: customer => customer.primaryContact || "—",
  },
  {
    label: "Phone",
    Icon: Phone,
    get: customer =>
      customer.contactDetails?.phone ||
      customer.companyDetails?.phone ||
      customer.phone ||
      "—",
  },
  {
    label: "Email",
    Icon: Mail,
    get: customer =>
      customer.contactDetails?.email ||
      customer.companyDetails?.email ||
      customer.email ||
      "—",
  },
  {
    label: "GSTIN",
    Icon: Receipt,
    get: customer => customer.companyDetails?.gstin || customer.gstin || "—",
  },
  {
    label: "PAN Number",
    Icon: CreditCard,
    get: customer =>
      customer.companyDetails?.panNumber || customer.panNumber || "—",
  },
  {
    label: "Billing Address",
    Icon: MapPin,
    get: customer => {
      const parts = [
        customer.companyDetails?.address,
        customer.companyDetails?.city,
        customer.companyDetails?.state,
        customer.companyDetails?.country,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(", ") : "—";
    },
  },
  {
    label: "Account Owner",
    Icon: Handshake,
    get: customer => customer.owner || "—",
  },
  {
    label: "Deals",
    Icon: Layers,
    get: customer => String(customer.dealCount),
  },
  {
    label: "Pipeline Value",
    Icon: CircleDollarSign,
    get: customer => formatCurrency(customer.pipelineValue),
  },
  {
    label: "Converted",
    Icon: CalendarDays,
    get: customer => formatCustomerDate(customer.convertedAt),
  },
];

/**
 * Flat string fields for the CSV export.
 * `cell()` returns JSX, so it can't be reused for the export.
 */
export const customerCsvFields: CustomerCsvField[] = [
  { label: "Company", get: customer => customer.company },
  { label: "Industry", get: customer => customer.industry },
  { label: "Primary Contact", get: customer => customer.primaryContact },
  {
    label: "Phone",
    get: customer =>
      customer.contactDetails?.phone ||
      customer.companyDetails?.phone ||
      customer.phone ||
      "",
  },
  {
    label: "Email",
    get: customer =>
      customer.contactDetails?.email ||
      customer.companyDetails?.email ||
      customer.email ||
      "",
  },
  {
    label: "GSTIN",
    get: customer => customer.companyDetails?.gstin || customer.gstin || "",
  },
  {
    label: "PAN",
    get: customer =>
      customer.companyDetails?.panNumber || customer.panNumber || "",
  },
  {
    label: "Billing Address",
    get: customer =>
      [
        customer.companyDetails?.address,
        customer.companyDetails?.city,
        customer.companyDetails?.state,
        customer.companyDetails?.country,
      ]
        .filter(Boolean)
        .join(", "),
  },
  {
    label: "Country",
    get: customer => customer.companyDetails?.country || "",
  },
  { label: "Account Owner", get: customer => customer.owner },
  { label: "Deals", get: customer => String(customer.dealCount) },
  { label: "Pipeline Value", get: customer => String(customer.pipelineValue) },
  { label: "Converted At", get: customer => customer.convertedAt },
  { label: "Notes", get: customer => customer.notes },
];

export const customerColumns: CustomerColumn[] = [
  {
    key: "company",
    header: "Customer",
    className: "min-w-[200px]",
    cell: customer => (
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-700">
          <Building2 size={15} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-blue-600 group-hover:text-blue-800">
            {customer.company}
          </p>
        </div>
      </div>
    ),
  },
  {
    key: "industry",
    header: "Industry",
    className: "whitespace-nowrap text-xs font-medium text-slate-800",
    cell: customer =>
      customer.industry ? (
        <span className="inline-flex items-center gap-2">
          <Factory size={13} className="shrink-0 text-slate-500" />
          {customer.industry}
        </span>
      ) : (
        <span className="text-slate-400">—</span>
      ),
  },
  {
    key: "primaryContact",
    header: "Primary Contact",
    className: "whitespace-nowrap text-xs font-medium text-slate-800",
    cell: customer =>
      customer.primaryContact ? (
        <span className="inline-flex items-center gap-2">
          <UserRound size={13} className="shrink-0 text-slate-500" />
          {customer.primaryContact}
        </span>
      ) : (
        <span className="text-slate-400">—</span>
      ),
  },
  {
    key: "phone",
    header: "Phone",
    className: "whitespace-nowrap text-xs font-medium text-slate-700",
    cell: customer => {
      const phone =
        customer.contactDetails?.phone ||
        customer.companyDetails?.phone ||
        customer.phone;
      return phone ? (
        <span className="inline-flex items-center gap-1.5">
          <Phone size={12} className="shrink-0 text-slate-400" />
          {phone}
        </span>
      ) : (
        <span className="text-slate-400">—</span>
      );
    },
  },
  {
    key: "email",
    header: "Email",
    className: "whitespace-nowrap text-xs font-medium text-slate-700",
    cell: customer => {
      const email =
        customer.contactDetails?.email ||
        customer.companyDetails?.email ||
        customer.email;
      return email ? (
        <span className="inline-flex items-center gap-1.5 max-w-[180px] truncate" title={email}>
          <Mail size={12} className="shrink-0 text-slate-400" />
          <span className="truncate">{email}</span>
        </span>
      ) : (
        <span className="text-slate-400">—</span>
      );
    },
  },
  {
    key: "gstin",
    header: "GSTIN",
    className: "whitespace-nowrap text-xs font-mono text-slate-700",
    cell: customer => {
      const gstin = customer.companyDetails?.gstin || customer.gstin;
      return gstin ? (
        <span>{gstin}</span>
      ) : (
        <span className="text-slate-400 font-sans">—</span>
      );
    },
  },
  {
    key: "panNumber",
    header: "PAN",
    className: "whitespace-nowrap text-xs font-mono text-slate-700",
    cell: customer => {
      const pan = customer.companyDetails?.panNumber || customer.panNumber;
      return pan ? (
        <span>{pan}</span>
      ) : (
        <span className="text-slate-400 font-sans">—</span>
      );
    },
  },
  {
    key: "owner",
    header: "Owner",
    className: "whitespace-nowrap text-xs font-medium text-slate-800",
    cell: customer => (
      <span className="inline-flex items-center gap-2">
        <Handshake size={13} className="shrink-0 text-slate-500" />
        {customer.owner || "—"}
      </span>
    ),
  },
  {
    key: "dealCount",
    header: "Deals",
    className: "whitespace-nowrap text-xs font-medium text-slate-800",
    cell: customer => (
      <span className="inline-flex items-center gap-2">
        <Layers size={13} className="shrink-0 text-slate-500" />
        {customer.dealCount}
      </span>
    ),
  },
  {
    key: "pipelineValue",
    header: "Pipeline",
    className: "whitespace-nowrap text-xs font-bold text-slate-900",
    cell: customer => formatCurrency(customer.pipelineValue),
  },
  {
    key: "notes",
    header: "Notes",
    className: "text-xs text-slate-800",
    cell: customer => (
      <span className="block max-w-[240px] truncate" title={customer.notes}>
        {customer.notes || "—"}
      </span>
    ),
  },
  {
    key: "convertedAt",
    header: "Converted",
    className: "whitespace-nowrap text-xs font-medium text-slate-700",
    cell: customer => formatCustomerDate(customer.convertedAt),
  },
];

/** Column keys/labels for the TableSettings popover (built once, not per render). */
export const customerColumnOptions = customerColumns.map(column => ({
  key: column.key,
  label: String(column.header),
}));
