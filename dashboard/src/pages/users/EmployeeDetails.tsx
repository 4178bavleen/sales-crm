import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, Camera, CreditCard, Eye, EyeOff, FileCheck2, FileText, Loader2, Sparkles, Trash2, UserPlus, UserRound } from 'lucide-react'
import EmployeeProfileDocumentsTab from '../employee-documents/EmployeeProfileDocumentsTab'
import type { EmployeeDetailOptions, EmployeeDetailUser, EmployeeProfileDetails } from '../../types/employeeDetail'
import { createEmployeeWithDetails, fetchEmployeeDetail, fetchEmployeeDetailOptions, removeEmployeeAvatar, saveEmployeeBank, saveEmployeeCompany, saveEmployeePersonal, uploadEmployeeAvatar, uploadEmployeeIdCard } from '../../lib/employeeDetails'
import { roleLabel } from '../../lib/users'
import { fetchRoles } from '../../lib/permissions'
import { resolveUploadUrl } from '../../lib/endpoints'
import { getSession, updateSessionUser } from '../../lib/auth'
import { validateProfilePhotoFile } from '../../lib/profile'

function generateTempPassword(): string {
  const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*'
  let pwd = ''
  for (let i = 0; i < 12; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length))
  return pwd
}

type Tab = 'personal' | 'bank' | 'company' | 'documents'
const inputCls = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 [color-scheme:light]'
const labelCls = 'mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700'

type FilePickerProps = {
  id: string
  label: string
  action: string
  detail: string
  icon: typeof Camera
  accept?: string
  onChange: (file: File) => void
}

function FilePicker({ id, label, action, detail, icon: Icon, accept, onChange }: FilePickerProps) {
  return (
    <div>
      <label htmlFor={id} className={`${labelCls} cursor-pointer`}>
        {label}
      </label>
      <label
        htmlFor={id}
        className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 transition hover:border-blue-400 hover:bg-blue-50/60 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-blue-600">{action}</span>
          <span className="block truncate text-xs text-slate-500">{detail}</span>
        </span>
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onChange(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}


function fileUrl(path?: string | null) {
  return resolveUploadUrl(path)
}

export default function EmployeeDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const isCreateMode = !id || id === 'new'
  const userId = isCreateMode ? 0 : Number(id)
  const [tab, setTab] = useState<Tab>('personal')
  const [user, setUser] = useState<EmployeeDetailUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(() => {
    const savedMsg = (location.state as { savedMsg?: string } | null)?.savedMsg
    return savedMsg ? { type: 'success', text: savedMsg } : null
  })

  const [personal, setPersonal] = useState<Record<string, string>>({ roleName: 'SALES_EMPLOYEE' })
  const [bank, setBank] = useState<Record<string, string>>({})
  const [company, setCompany] = useState<Record<string, string>>({ employmentType: 'FULL_TIME', employmentStatus: 'ACTIVE' })
  const [options, setOptions] = useState<EmployeeDetailOptions>({ departments: [], designations: [], managers: [], roles: [] })
  const [customDepartmentMode, setCustomDepartmentMode] = useState(false)
  const [roleOptions, setRoleOptions] = useState<Array<{ id: number; name: string }>>([])
  const [showPassword, setShowPassword] = useState(false)
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null)
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<string>('')
  const [pendingIdCardFile, setPendingIdCardFile] = useState<File | null>(null)

  useEffect(() => {
    return () => {
      if (pendingAvatarPreview) URL.revokeObjectURL(pendingAvatarPreview)
    }
  }, [pendingAvatarPreview])

  const hydrate = (u: EmployeeDetailUser) => {
    const p: EmployeeProfileDetails = u.employeeProfile ?? ({} as EmployeeProfileDetails)
    setUser(u)
    setPersonal({
      fullName: u.name || '', fatherName: p.fatherName || '', mobileNumber: u.phone || '',
      emergencyMobileNumber: p.emergencyMobile || '', email: u.email || '', aadharNumber: p.aadharNumber || '',
      panNumber: p.panNumber || '', bloodGroup: p.bloodGroup || '', dateOfBirth: p.dateOfBirth?.slice(0, 10) || '',
      state: p.state || '', city: p.city || '', permanentAddress: p.permanentAddress || '', avatarPath: p.avatarPath || '',
    })
    setBank({ bankName: p.bankName || '', accountNumber: p.bankAccountNumber || '', ifscCode: p.bankIfscCode || '' })
    setCompany({
      employeeCode: p.employeeCode || '',
      departmentId: p.departmentId ? String(p.departmentId) : '',
      departmentName: p.department?.name || '',
      designation: p.designationTitle || p.designation?.name || '',
      managerId: p.managerId ? String(p.managerId) : '',
      salary: p.salary !== null && p.salary !== undefined ? String(p.salary) : '',
      shiftStart: p.shiftStart || '',
      shiftEnd: p.shiftEnd || '',
      workLocation: p.workLocation || '',
      joiningDate: u.joiningDate?.slice(0, 10) || '',
      officialMail: p.officialMail || '', idCardPath: p.idCardPath || '', idCardName: p.idCardName || '', laptopOrMobile: p.laptopOrMobile || '',
      employmentType: p.employmentType || 'FULL_TIME', employmentStatus: p.employmentStatus || 'ACTIVE', assignedClient: p.assignedClient || '',
      workAssigned: p.workAssigned || '', lastWorkingDate: p.lastWorkingDate?.slice(0, 10) || '', handoverName: p.handoverName || '', handoverDate: p.handoverDate?.slice(0, 10) || '',
    })
    setCustomDepartmentMode(false)
    if (p.department) {
      setOptions((prev) =>
        prev.departments.some((d) => d.id === p.department!.id)
          ? prev
          : { ...prev, departments: [...prev.departments, p.department!].sort((a, b) => a.name.localeCompare(b.name)) },
      )
    }
  }

  useEffect(() => {
    let active = true
    async function load() {
      try {
        setLoading(true)
        if (isCreateMode) {
          const [opts, roles] = await Promise.all([
            fetchEmployeeDetailOptions().catch(() => ({ departments: [], designations: [], managers: [], roles: [] })),
            fetchRoles().catch(() => []),
          ])
          if (!active) return
          const availableRoles = roles.length > 0 ? roles : (opts.roles ?? [])
          setOptions(opts)
          setRoleOptions(availableRoles)
          const preferredRole =
            availableRoles.find((r) => r.name === 'SALES_EMPLOYEE')?.name ??
            availableRoles[0]?.name ??
            'SALES_EMPLOYEE'
          setUser(null)
          setPersonal({ roleName: preferredRole, password: '' })
          setBank({})
          setCompany({ employmentType: 'FULL_TIME', employmentStatus: 'ACTIVE' })
          setPendingAvatarFile(null)
          setPendingAvatarPreview('')
          setPendingIdCardFile(null)
          setTab('personal')
        } else {
          const [detail, opts, roles] = await Promise.all([
            fetchEmployeeDetail(userId),
            fetchEmployeeDetailOptions().catch(() => ({ departments: [], designations: [], managers: [], roles: [] })),
            fetchRoles().catch(() => []),
          ])
          if (!active) return
          setOptions(opts)
          setRoleOptions(roles.length > 0 ? roles : (opts.roles ?? []))
          hydrate(detail)
        }
      }
      catch (e: any) { if (active) setMsg({ type: 'error', text: e.message || 'Failed to load employee' }) }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [isCreateMode, userId])

  const buildCompanyPayload = () => ({
    ...company,
    departmentId: customDepartmentMode ? null : (company.departmentId ? Number(company.departmentId) : null),
    departmentName: customDepartmentMode ? (company.departmentName || '').trim() || null : null,
    managerId: company.managerId ? Number(company.managerId) : null,
    salary: company.salary !== '' && company.salary !== undefined ? Number(company.salary) : null,
  })

  const handleSaveCompany = () => {
    if (isCreateMode) {
      void handleCreateEmployee()
      return
    }
    void run(() => saveEmployeeCompany(userId, buildCompanyPayload()), 'Company details saved')
  }

  const handleCreateEmployee = async () => {
    const fullName = (personal.fullName || '').trim()
    const email = (personal.email || '').trim()
    const password = personal.password || ''
    const roleName = (personal.roleName || 'SALES_EMPLOYEE').trim()

    if (fullName.length < 2) {
      setTab('personal')
      setMsg({ type: 'error', text: 'Full Name is required (minimum 2 characters).' })
      return
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setTab('personal')
      setMsg({ type: 'error', text: 'Please enter a valid Email address.' })
      return
    }
    if (password.length < 8) {
      setTab('personal')
      setMsg({ type: 'error', text: 'Password must be at least 8 characters long.' })
      return
    }

    try {
      setSaving(true)
      setMsg(null)
      const created = await createEmployeeWithDetails({
        ...personal,
        ...bank,
        ...buildCompanyPayload(),
        fullName,
        email,
        password,
        roleName,
      })

      const uploadWarnings: string[] = []
      if (pendingAvatarFile) {
        try { await uploadEmployeeAvatar(created.id, pendingAvatarFile) }
        catch { uploadWarnings.push('profile photo') }
      }
      if (pendingIdCardFile) {
        try { await uploadEmployeeIdCard(created.id, pendingIdCardFile) }
        catch { uploadWarnings.push('ID card') }
      }

      const savedMsg = uploadWarnings.length
        ? `Employee "${created.name}" created, but failed to upload: ${uploadWarnings.join(', ')}. You can re-upload below.`
        : `Employee "${created.name}" created successfully.`

      navigate(`/employees/${created.id}`, { replace: true, state: { savedMsg } })
    } catch (e: any) {
      setMsg({ type: 'error', text: e.message || 'Failed to create employee' })
    } finally {
      setSaving(false)
    }
  }

  const run = async (fn: () => Promise<EmployeeDetailUser>, ok: string) => {
    try {
      setSaving(true)
      setMsg(null)
      const updated = await fn()
      hydrate(updated)
      if (updated.id === getSession()?.user.id) {
        updateSessionUser({
          name: updated.name,
          email: updated.email,
          phone: updated.phone ?? null,
          avatarPath: updated.employeeProfile?.avatarPath ?? null,
        })
      }
      setMsg({ type: 'success', text: ok })
    }
    catch (e: any) { setMsg({ type: 'error', text: e.message || 'Save failed' }) }
    finally { setSaving(false) }
  }

  const designationOptions = roleOptions.map((r) => roleLabel(r.name))
  const currentDesignation = company.designation || ''
  const hasLegacyDesignation =
    currentDesignation.length > 0 && !designationOptions.includes(currentDesignation)

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading employee details...</div>
  if (!isCreateMode && !user) return <div className="p-6 text-sm text-rose-600">Employee not found.</div>

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/employees')} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"><ArrowLeft size={16} /></button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{isCreateMode ? 'Add New Employee' : user?.name}</h1>
            <p className="text-xs text-slate-500">
              {isCreateMode
                ? 'Fill in Personal, Bank, and Company details, then create the employee record.'
                : `${user?.email} • ${user?.role?.name ? roleLabel(user.role.name) : 'Employee'}`}
            </p>
          </div>
        </div>
        {isCreateMode && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleCreateEmployee()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
            {saving ? 'Creating...' : 'Create Employee'}
          </button>
        )}
      </div>

      {msg && <div className={`rounded-xl border px-4 py-3 text-sm ${msg.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{msg.text}</div>}

      <div className="flex gap-2 border-b border-slate-200">
        {([
          ['personal', 'Personal Details', UserRound],
          ['bank', 'Bank Details', CreditCard],
          ['company', 'Company Details', Building2],
          ...(!isCreateMode ? [['documents', 'Documents', FileCheck2] as const] : []),
        ] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium cursor-pointer ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><Icon size={16} />{label}</button>
        ))}
      </div>

      {tab === 'personal' && (
        <form onSubmit={(e) => { e.preventDefault(); if (isCreateMode) { void handleCreateEmployee() } else { void run(() => saveEmployeePersonal(userId, personal), 'Personal details saved') } }} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center">
            <div className="relative h-24 w-24 shrink-0">
              <div className="h-full w-full overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow-sm ring-1 ring-slate-200">
                {(isCreateMode ? pendingAvatarPreview : personal.avatarPath) ? (
                  <img src={isCreateMode ? pendingAvatarPreview : fileUrl(personal.avatarPath)} alt="Employee profile" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400"><UserRound size={32} /></div>
                )}
              </div>
              {saving && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 text-blue-600"><Loader2 size={20} className="animate-spin" /></span>}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">Profile photo</p>
                {!isCreateMode && personal.avatarPath && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void run(() => removeEmployeeAvatar(userId), 'Profile photo removed')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                )}
              </div>
              <FilePicker
                id="employee-avatar"
                label="Image"
                action={(isCreateMode ? pendingAvatarFile : personal.avatarPath) ? 'Change photo' : 'Upload photo'}
                detail={
                  isCreateMode
                    ? (pendingAvatarFile?.name || 'JPG, PNG or WEBP up to 5 MB')
                    : (personal.avatarPath ? personal.avatarPath.split('/').pop() || 'Current photo' : 'JPG, PNG or WEBP up to 5 MB')
                }
                icon={Camera}
                accept="image/jpeg,image/png,image/webp"
                onChange={(file) => {
                  const validationErr = validateProfilePhotoFile(file)
                  if (validationErr) {
                    setMsg({ type: 'error', text: validationErr })
                    return
                  }
                  if (isCreateMode) {
                    setPendingAvatarFile(file)
                    setPendingAvatarPreview(URL.createObjectURL(file))
                  } else {
                    void run(() => uploadEmployeeAvatar(userId, file), 'Image uploaded')
                  }
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[['fullName', isCreateMode ? 'Full Name *' : 'Full Name'],['fatherName',"Father's Name"],['mobileNumber','Mobile Number'],['emergencyMobileNumber','Emergency Mobile Number'],['email', isCreateMode ? 'Email *' : 'Email'],['aadharNumber','Aadhar Number'],['panNumber','PAN Number'],['bloodGroup','Blood Group'],['state','State'],['city','City']].map(([k,l]) => (
              <div key={k}><label className={labelCls}>{l}</label><input type={k === 'email' ? 'email' : 'text'} className={inputCls} value={personal[k] || ''} onChange={(e) => setPersonal({ ...personal, [k]: e.target.value })} /></div>
            ))}
            <div><label className={labelCls}>Date of Birth</label><input type="date" className={inputCls} value={personal.dateOfBirth || ''} onChange={(e) => setPersonal({ ...personal, dateOfBirth: e.target.value })} /></div>
            {isCreateMode && (
              <>
                <div>
                  <label className={labelCls}>System Role *</label>
                  <select
                    className={inputCls}
                    value={personal.roleName || 'SALES_EMPLOYEE'}
                    onChange={(e) => setPersonal({ ...personal, roleName: e.target.value })}
                  >
                    {(roleOptions.length > 0
                      ? roleOptions
                      : [{ id: 0, name: 'SALES_EMPLOYEE' }]
                    ).map((r) => (
                      <option key={r.name} value={r.name}>{roleLabel(r.name)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-700">Password *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setPersonal({ ...personal, password: generateTempPassword() })
                        setShowPassword(true)
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      <Sparkles size={12} /> Generate Strong
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className={`${inputCls} pr-10 font-mono`}
                      value={personal.password || ''}
                      onChange={(e) => setPersonal({ ...personal, password: e.target.value })}
                      placeholder="Minimum 8 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </>
            )}
            <div className="md:col-span-2"><label className={labelCls}>Permanent Address</label><textarea className={inputCls} rows={3} value={personal.permanentAddress || ''} onChange={(e) => setPersonal({ ...personal, permanentAddress: e.target.value })} /></div>
          </div>
          <button disabled={saving} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60">
            {saving ? (isCreateMode ? 'Creating...' : 'Saving...') : (isCreateMode ? 'Create Employee' : 'Save Personal Details')}
          </button>
        </form>
      )}

      {tab === 'bank' && (
        <form onSubmit={(e) => { e.preventDefault(); if (isCreateMode) { void handleCreateEmployee() } else { void run(() => saveEmployeeBank(userId, bank), 'Bank details saved') } }} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[['bankName','Bank Name'],['accountNumber','Account Number'],['ifscCode','IFSC Code']].map(([k,l]) => (
              <div key={k}><label className={labelCls}>{l}</label><input className={inputCls} value={bank[k] || ''} onChange={(e) => setBank({ ...bank, [k]: e.target.value })} /></div>
            ))}
          </div>
          <button disabled={saving} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60">
            {saving ? (isCreateMode ? 'Creating...' : 'Saving...') : (isCreateMode ? 'Create Employee' : 'Save Bank Details')}
          </button>
        </form>
      )}

      {tab === 'company' && (
        <form onSubmit={(e) => { e.preventDefault(); handleSaveCompany() }} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div><label className={labelCls}>Employee Code</label><input className={inputCls} value={company.employeeCode || ''} onChange={(e) => setCompany({ ...company, employeeCode: e.target.value })} /></div>
            <div className="space-y-2">
              <label className={labelCls}>Department</label>
              <select
                className={inputCls}
                value={customDepartmentMode ? '__CUSTOM__' : (company.departmentId || '')}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '__CUSTOM__') {
                    setCustomDepartmentMode(true)
                    setCompany({ ...company, departmentId: '', departmentName: '' })
                  } else {
                    setCustomDepartmentMode(false)
                    const dept = options.departments.find((d) => String(d.id) === val)
                    setCompany({ ...company, departmentId: val, departmentName: dept?.name || '' })
                  }
                }}
              >
                <option value="">-- Select Department --</option>
                {options.departments.map((d) => (
                  <option key={d.id} value={String(d.id)}>{d.name}</option>
                ))}
                <option value="__CUSTOM__">+ Add New Department...</option>
              </select>
              {customDepartmentMode && (
                <input
                  className={inputCls}
                  value={company.departmentName || ''}
                  onChange={(e) => setCompany({ ...company, departmentName: e.target.value })}
                  placeholder="Enter department name (e.g. Sales, HR, Engineering)"
                />
              )}
            </div>
            <div className="space-y-2">
              <label className={labelCls}>Designation / Role</label>
              <select
                className={inputCls}
                value={company.designation || ''}
                onChange={(e) => setCompany({ ...company, designation: e.target.value })}
              >
                <option value="">-- Select Designation / Role --</option>
                {designationOptions.map((label) => (
                  <option key={label} value={label}>{label}</option>
                ))}
                {hasLegacyDesignation && (
                  <option value={company.designation}>{company.designation}</option>
                )}
              </select>
            </div>
            <div>
              <label className={labelCls}>Reporting Manager</label>
              <select
                className={inputCls}
                value={company.managerId || ''}
                onChange={(e) => setCompany({ ...company, managerId: e.target.value })}
              >
                <option value="">-- Select Reporting Manager --</option>
                {options.managers
                  .filter((m) => isCreateMode || m.id !== userId)
                  .map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name}{m.role?.name ? ` (${roleLabel(m.role.name)})` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Monthly Salary (INR)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputCls}
                value={company.salary ?? ''}
                onChange={(e) => setCompany({ ...company, salary: e.target.value })}
                placeholder="e.g. 25000"
              />
            </div>
            <div><label className={labelCls}>Joining Date</label><input type="date" className={inputCls} value={company.joiningDate || ''} onChange={(e) => setCompany({ ...company, joiningDate: e.target.value })} /></div>
            <div><label className={labelCls}>Official Mail</label><input className={inputCls} value={company.officialMail || ''} onChange={(e) => setCompany({ ...company, officialMail: e.target.value })} /></div>
            <div><label className={labelCls}>Work Location</label><input className={inputCls} value={company.workLocation || ''} onChange={(e) => setCompany({ ...company, workLocation: e.target.value })} placeholder="e.g. Mohali / On-site" /></div>
            <div><label className={labelCls}>Shift Start</label><input className={inputCls} value={company.shiftStart || ''} onChange={(e) => setCompany({ ...company, shiftStart: e.target.value })} placeholder="e.g. 10:00 AM" /></div>
            <div><label className={labelCls}>Shift End</label><input className={inputCls} value={company.shiftEnd || ''} onChange={(e) => setCompany({ ...company, shiftEnd: e.target.value })} placeholder="e.g. 6:30 PM" /></div>
            <div>
              <FilePicker
                id="employee-id-card"
                label="ID Card"
                action={(isCreateMode ? pendingIdCardFile : company.idCardPath) ? 'Replace ID card' : 'Upload ID card'}
                detail={
                  isCreateMode
                    ? (pendingIdCardFile?.name || 'PDF, JPG or PNG up to 5 MB')
                    : (company.idCardPath ? 'ID card uploaded' : 'PDF, JPG or PNG up to 5 MB')
                }
                icon={FileText}
                onChange={(file) => {
                  if (isCreateMode) {
                    setPendingIdCardFile(file)
                  } else {
                    void run(() => uploadEmployeeIdCard(userId, file), 'ID card uploaded')
                  }
                }}
              />
              {!isCreateMode && company.idCardPath && <a href={fileUrl(company.idCardPath)} target="_blank" rel="noreferrer" className="mt-2 block text-xs font-medium text-blue-600 hover:underline">{company.idCardName || 'View ID Card'}</a>}
            </div>

            <div><label className={labelCls}>Laptop / Mobile</label><input className={inputCls} value={company.laptopOrMobile || ''} onChange={(e) => setCompany({ ...company, laptopOrMobile: e.target.value })} /></div>
            <div><label className={labelCls}>Employment Type</label><select className={inputCls} value={company.employmentType || 'FULL_TIME'} onChange={(e) => setCompany({ ...company, employmentType: e.target.value })}><option value="FULL_TIME">Full Time</option><option value="PART_TIME">Part Time</option><option value="CONTRACT">Contract</option><option value="INTERN">Intern</option></select></div>
            <div><label className={labelCls}>Employment Status</label><select className={inputCls} value={company.employmentStatus || 'ACTIVE'} onChange={(e) => setCompany({ ...company, employmentStatus: e.target.value })}><option value="ACTIVE">Active</option><option value="PROBATION">Probation</option><option value="ON_LEAVE">On Leave</option><option value="NOTICE_PERIOD">Notice Period</option><option value="RESIGNED">Resigned</option><option value="TERMINATED">Terminated</option><option value="INACTIVE">Inactive</option></select></div>
            <div><label className={labelCls}>Assigned Client</label><input className={inputCls} value={company.assignedClient || ''} onChange={(e) => setCompany({ ...company, assignedClient: e.target.value })} /></div>
            <div className="md:col-span-2"><label className={labelCls}>Work Assigned</label><textarea className={inputCls} rows={3} value={company.workAssigned || ''} onChange={(e) => setCompany({ ...company, workAssigned: e.target.value })} /></div>
            <div><label className={labelCls}>Last Working Date</label><input type="date" className={inputCls} value={company.lastWorkingDate || ''} onChange={(e) => setCompany({ ...company, lastWorkingDate: e.target.value })} /></div>
            <div><label className={labelCls}>Handover Name</label><input className={inputCls} value={company.handoverName || ''} onChange={(e) => setCompany({ ...company, handoverName: e.target.value })} /></div>
            <div><label className={labelCls}>Handover Date</label><input type="date" className={inputCls} value={company.handoverDate || ''} onChange={(e) => setCompany({ ...company, handoverDate: e.target.value })} /></div>
          </div>
          <button disabled={saving} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer disabled:opacity-60">
            {saving ? (isCreateMode ? 'Creating...' : 'Saving...') : (isCreateMode ? 'Create Employee' : 'Save Company Details')}
          </button>
        </form>
      )}

      {tab === 'documents' && !isCreateMode && user && (
        <EmployeeProfileDocumentsTab userId={user.id} employeeName={user.name} />
      )}
    </div>
  )
}
