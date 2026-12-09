import { useEffect, useState } from "react";
import {
  Building2,
  Handshake,
  StickyNote,
  CalendarDays,
  X,
  UserRound,
  Check,
  AlertCircle,
  Factory,
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
  Receipt,
  CreditCard,
} from "lucide-react";
import type { CustomerFormValues } from "../../types/customer";
import { CUSTOMER_OWNERS } from "../../types/customer";
import type { CustomerFormProps } from "../../types/customerForm";
import {
  INDIAN_STATE_NAMES,
  findMatchingState,
  getCitiesForState,
} from "../../lib/locations";

function today() {
  return new Date().toISOString().slice(0, 10);
}

const emptyValues: CustomerFormValues = {
  company: "",
  primaryContact: "",
  phone: "",
  email: "",
  gstin: "",
  panNumber: "",
  owner: CUSTOMER_OWNERS[0] ?? "",
  convertedAt: today(),
  notes: "",
  address: "",
  city: "",
  state: "",
  country: "",
};

export default function CustomerForm({
  mode,
  values,
  companies = [],
  contacts = [],
  owners = [],
  onClose,
  onSubmit,
}: CustomerFormProps) {
  const initialValues: CustomerFormValues = values
    ? {
        ...values,
        company: values.company === "—" ? "" : values.company,
        primaryContact: values.primaryContact === "—" ? "" : values.primaryContact,
        phone: values.phone || "",
        email: values.email || "",
        gstin: values.gstin || "",
        panNumber: values.panNumber || "",
        owner: values.owner === "Unassigned" ? "" : values.owner,
        address: values.address || "",
        city: values.city || "",
        state: values.state || "",
        country: values.country || "",
      }
    : emptyValues;
  const [form, setForm] = useState<CustomerFormValues>(initialValues);
  const [customStateMode, setCustomStateMode] = useState<boolean>(() => {
    const s = (initialValues.state || "").trim();
    return Boolean(s) && !findMatchingState(s);
  });
  const [customCityMode, setCustomCityMode] = useState<boolean>(() => {
    const s = (initialValues.state || "").trim();
    const c = (initialValues.city || "").trim();
    if (!c) return false;
    const cities = getCitiesForState(s);
    return cities.length > 0 && !cities.some((item) => item.toLowerCase() === c.toLowerCase());
  });
  const [showErrors, setShowErrors] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEdit = mode === "edit";

  function update<K extends keyof CustomerFormValues>(
    key: K,
    value: CustomerFormValues[K]
  ) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  // Esc closes the modal
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const companyInvalid = !form.company || !form.company.trim();
  const trimmedEmail = (form.email || "").trim();
  const emailInvalid =
    Boolean(trimmedEmail) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  // Find linked objects for real-time live preview
  const selectedCompanyObj = companies.find(
    (c) => c.name.toLowerCase() === (form.company || "").trim().toLowerCase()
  );

  function handleCompanyChange(value: string) {
    const matched = companies.find(
      (c) => c.name.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched) {
      const nextState = form.state || matched.state || "";
      const nextCity = form.city || matched.city || "";
      const matchedStateKey = findMatchingState(nextState);
      const cities = getCitiesForState(matchedStateKey);
      setCustomStateMode(Boolean(nextState.trim()) && !matchedStateKey);
      setCustomCityMode(
        Boolean(nextCity.trim()) &&
          cities.length > 0 &&
          !cities.some((item) => item.toLowerCase() === nextCity.trim().toLowerCase())
      );
    }
    setForm((previous) => ({
      ...previous,
      company: value,
      ...(matched
        ? {
            gstin: previous.gstin || matched.gstin || "",
            panNumber: previous.panNumber || matched.panNumber || "",
            phone: previous.phone || matched.phone || "",
            email: previous.email || matched.email || "",
            address: previous.address || matched.address || "",
            city: previous.city || matched.city || "",
            state: previous.state || matched.state || "",
            country: previous.country || matched.country || "",
          }
        : {}),
    }));
  }

  const matchedStateOption = findMatchingState(form.state);
  const availableCities = getCitiesForState(matchedStateOption);
  const isCustomState = customStateMode || (Boolean((form.state || "").trim()) && !matchedStateOption);
  const isCustomCity =
    isCustomState ||
    customCityMode ||
    (Boolean((form.city || "").trim()) &&
      availableCities.length > 0 &&
      !availableCities.some((c) => c.toLowerCase() === (form.city || "").trim().toLowerCase()));

  function handleStateSelect(selected: string) {
    if (selected === "__CUSTOM__") {
      setCustomStateMode(true);
      setCustomCityMode(true);
      setForm((prev) => ({ ...prev, state: "", city: "" }));
      return;
    }

    setCustomStateMode(false);
    setCustomCityMode(false);
    const nextCities = getCitiesForState(selected);
    setForm((prev) => {
      const keepCity =
        prev.city &&
        nextCities.some((c) => c.toLowerCase() === prev.city!.trim().toLowerCase());
      return {
        ...prev,
        state: selected,
        city: keepCity ? prev.city : "",
        country: prev.country?.trim() ? prev.country : selected ? "India" : "",
      };
    });
  }

  function handleCitySelect(selected: string) {
    if (selected === "__CUSTOM__") {
      setCustomCityMode(true);
      update("city", "");
      return;
    }
    setCustomCityMode(false);
    update("city", selected);
  }

  function handlePrimaryContactChange(value: string) {
    const matched = contacts.find(
      (ct) => ct.name.toLowerCase() === value.trim().toLowerCase()
    );
    setForm((previous) => ({
      ...previous,
      primaryContact: value,
      ...(matched
        ? {
            phone: previous.phone || matched.phone || "",
            email: previous.email || matched.email || "",
          }
        : {}),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    if (companyInvalid || emailInvalid) return;

    setIsSubmitting(true);
    try {
      const matchedCompany = companies.find(
        (c) => c.name.toLowerCase() === form.company.trim().toLowerCase()
      );
      const matchedContact = contacts.find(
        (c) => c.name.toLowerCase() === form.primaryContact.trim().toLowerCase()
      );
      const matchedOwner = owners.find(
        (o) => o.name.toLowerCase() === form.owner.trim().toLowerCase()
      );

      // If user typed a custom/empty contact or cleared it, don't send a dead/stale ID
      const resolvedContactId = form.primaryContact.trim()
        ? (matchedContact?.id ?? null)
        : null;

      const resolvedCompanyId = form.company.trim()
        ? (matchedCompany?.id ?? null)
        : null;

      await onSubmit({
        companyId: resolvedCompanyId,
        companyName: form.company.trim(),
        primaryContactId: resolvedContactId,
        primaryContactName: form.primaryContact.trim(),
        ownerId: matchedOwner?.id ?? form.ownerId ?? null,
        company: form.company.trim(),
        primaryContact: form.primaryContact.trim(),
        phone: (form.phone || "").trim(),
        email: (form.email || "").trim(),
        gstin: (form.gstin || "").trim().toUpperCase(),
        panNumber: (form.panNumber || "").trim().toUpperCase(),
        owner: form.owner.trim(),
        convertedAt: form.convertedAt || today(),
        notes: (form.notes || "").trim(),
        address: (form.address || "").trim(),
        city: (form.city || "").trim(),
        state: (form.state || "").trim(),
        country: (form.country || "").trim(),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Customer Account" : "Create Customer Account"}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-6 py-4.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-[#154fc1] shadow-xs">
              <Building2 size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950">
                {isEdit ? "Edit Customer Account" : "Create New Customer Account"}
              </h2>
              <p className="text-xs font-semibold text-slate-500">
                {isEdit
                  ? "Update client relationship, primary contact, and account owner"
                  : "Register a verified client account and link key stakeholder details"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Modal Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns: Form Fields */}
            <div className="lg:col-span-2 space-y-5">
              {/* Company Selection / Input */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1.5">
                  Corporate Account / Company Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    type="text"
                    required
                    list="customer-company-list"
                    placeholder="e.g. Acme Industrial Technologies"
                    value={form.company}
                    onChange={(e) => handleCompanyChange(e.target.value)}
                    className={`w-full rounded-xl border bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${
                      showErrors && companyInvalid
                        ? "border-rose-400 bg-rose-50/20"
                        : "border-slate-300"
                    }`}
                  />
                  <datalist id="customer-company-list">
                    {companies.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                {showErrors && companyInvalid && (
                  <p className="mt-1 text-[11px] font-bold text-rose-600">
                    Company name is required.
                  </p>
                )}
              </div>

              {/* Tax & Compliance Row: GSTIN & PAN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    GST Number (GSTIN)
                  </label>
                  <div className="relative">
                    <Receipt
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                      type="text"
                      maxLength={30}
                      placeholder="e.g. 03ABCDE1234F1Z5"
                      value={form.gstin || ""}
                      onChange={(e) =>
                        update("gstin", e.target.value.toUpperCase())
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-950 placeholder:text-slate-400 placeholder:font-normal placeholder:normal-case placeholder:tracking-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    15-character GST identification number (optional)
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    PAN Number
                  </label>
                  <div className="relative">
                    <CreditCard
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                      type="text"
                      maxLength={20}
                      placeholder="e.g. ABCDE1234F"
                      value={form.panNumber || ""}
                      onChange={(e) =>
                        update("panNumber", e.target.value.toUpperCase())
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-950 placeholder:text-slate-400 placeholder:font-normal placeholder:normal-case placeholder:tracking-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    10-character Permanent Account Number (optional)
                  </p>
                </div>
              </div>

              {/* Primary Contact & Owner Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Primary Contact */}
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    Primary Contact Name
                  </label>
                  <div className="relative">
                    <UserRound
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                      type="text"
                      list="customer-contact-list"
                      placeholder="e.g. Eleanor Vance"
                      value={form.primaryContact}
                      onChange={(e) => handlePrimaryContactChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                    <datalist id="customer-contact-list">
                      {contacts.map((ct) => (
                        <option key={ct.id} value={ct.name} />
                      ))}
                    </datalist>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Lead representative or chief stakeholder
                  </p>
                </div>

                {/* Account Owner */}
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    Account Owner
                  </label>
                  <div className="relative">
                    <Handshake
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <select
                      value={form.owner}
                      onChange={(e) => update("owner", e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-8 py-2.5 text-xs font-semibold text-slate-950 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 appearance-none cursor-pointer"
                    >
                      {owners.length > 0
                        ? owners.map((u) => (
                            <option key={u.id} value={u.name}>
                              {u.name}
                            </option>
                          ))
                        : CUSTOMER_OWNERS.map((owner) => (
                            <option key={owner} value={owner}>
                              {owner}
                            </option>
                          ))}
                    </select>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Internal sales rep managing the account
                  </p>
                </div>
              </div>

              {/* Contact Details Row: Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    Contact Phone
                  </label>
                  <div className="relative">
                    <Phone
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                      type="tel"
                      maxLength={30}
                      placeholder="e.g. +91 98765 43210"
                      value={form.phone || ""}
                      onChange={(e) => update("phone", e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Primary phone or mobile number
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    Contact Email
                  </label>
                  <div className="relative">
                    <Mail
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    />
                    <input
                      type="email"
                      maxLength={254}
                      placeholder="e.g. billing@company.com"
                      value={form.email || ""}
                      onChange={(e) => update("email", e.target.value)}
                      className={`w-full rounded-xl border bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 ${
                        showErrors && emailInvalid
                          ? "border-rose-400 bg-rose-50/20"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                  {showErrors && emailInvalid ? (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">
                      Please enter a valid email address.
                    </p>
                  ) : (
                    <p className="mt-1 text-[10px] text-slate-400">
                      Used for invoices, proposals &amp; updates
                    </p>
                  )}
                </div>
              </div>

              {/* Converted Date */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1.5">
                  Account Onboarded / Converted On
                </label>
                <div className="relative">
                  <CalendarDays
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                  />
                  <input
                    type="date"
                    value={form.convertedAt}
                    onChange={(e) => update("convertedAt", e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-slate-950 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              {/* Billing / Registered Address */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <MapPin size={14} className="text-[#1d61e7]" />
                    <span>Billing &amp; Office Address</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">Used on invoices &amp; proposals</span>
                </label>
                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Street address (e.g. SCO 45, Sector 62, Phase 8)"
                    value={form.address || ""}
                    onChange={(e) => update("address", e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {/* State Dropdown */}
                    <div className="space-y-1.5">
                      <select
                        aria-label="State"
                        value={isCustomState ? "__CUSTOM__" : (matchedStateOption || "")}
                        onChange={(e) => handleStateSelect(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer"
                      >
                        <option value="">-- Select State --</option>
                        {INDIAN_STATE_NAMES.map((stateName) => (
                          <option key={stateName} value={stateName}>
                            {stateName}
                          </option>
                        ))}
                        <option value="__CUSTOM__">Other / Custom State...</option>
                      </select>
                      {isCustomState && (
                        <input
                          type="text"
                          placeholder="Enter state"
                          value={form.state || ""}
                          onChange={(e) => update("state", e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        />
                      )}
                    </div>

                    {/* City Dropdown (corresponding to selected State) */}
                    <div className="space-y-1.5">
                      {!isCustomState ? (
                        <select
                          aria-label="City"
                          disabled={!matchedStateOption}
                          value={
                            isCustomCity
                              ? "__CUSTOM__"
                              : (availableCities.find(
                                  (c) =>
                                    c.toLowerCase() === (form.city || "").trim().toLowerCase()
                                ) || "")
                          }
                          onChange={(e) => handleCitySelect(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                        >
                          <option value="">
                            {matchedStateOption ? "-- Select City --" : "Select State first"}
                          </option>
                          {availableCities.map((cityName) => (
                            <option key={cityName} value={cityName}>
                              {cityName}
                            </option>
                          ))}
                          {matchedStateOption && (
                            <option value="__CUSTOM__">Other / Custom City...</option>
                          )}
                        </select>
                      ) : null}

                      {isCustomCity && (
                        <input
                          type="text"
                          placeholder="Enter city"
                          value={form.city || ""}
                          onChange={(e) => update("city", e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        />
                      )}
                    </div>

                    {/* Country */}
                    <div>
                      <input
                        type="text"
                        placeholder="Country"
                        value={form.country || ""}
                        onChange={(e) => update("country", e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Conversion Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1.5">
                  Account Notes &amp; Special Arrangements
                </label>
                <div className="relative">
                  <StickyNote
                    size={15}
                    className="absolute left-3.5 top-3 text-slate-500"
                  />
                  <textarea
                    rows={4}
                    placeholder="Enter onboarding details, contract references, service-level expectations, or account background..."
                    value={form.notes}
                    onChange={(e) => update("notes", e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-xs font-semibold text-slate-950 placeholder:text-slate-400 placeholder:font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Live Account Preview Card */}
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-3">
                  Account Card Preview
                </p>

                <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#154fc1] font-extrabold text-sm shadow-xs">
                      {(form.company || "C").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {form.company || "Company Name"}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                        <Factory size={11} className="text-slate-400" />
                        {selectedCompanyObj ? "Verified Client" : "Corporate Account"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">Contact:</span>
                      <span className="font-bold text-slate-800 truncate max-w-[140px]">
                        {form.primaryContact || "Unassigned"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">Phone:</span>
                      <span className="font-bold text-slate-800 truncate max-w-[140px]">
                        {form.phone || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">Email:</span>
                      <span className="font-bold text-slate-800 truncate max-w-[140px]">
                        {form.email || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">GSTIN:</span>
                      <span className="font-bold text-slate-800 font-mono truncate max-w-[140px]">
                        {form.gstin || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">PAN:</span>
                      <span className="font-bold text-slate-800 font-mono truncate max-w-[140px]">
                        {form.panNumber || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">Owner:</span>
                      <span className="font-bold text-slate-800 truncate max-w-[140px]">
                        {form.owner || "Unassigned"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium">Status:</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-600/20">
                        <ShieldCheck size={11} />
                        Active Client
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs text-blue-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={15} className="shrink-0 text-blue-600 mt-0.5" />
                    <p className="text-[11px] leading-relaxed">
                      Deal counts and total pipeline values are synchronized automatically from deals linked with this client account.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200/80 pt-4 bg-white">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:bg-blue-700 transition cursor-pointer disabled:opacity-50"
            >
              <Check size={15} />
              <span>{isEdit ? "Save Changes" : "Create Customer"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
