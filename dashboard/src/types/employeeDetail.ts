export type EmployeeProfileDetails = {
  id: number;
  employeeCode?: string | null;
  departmentId?: number | null;
  department?: { id: number; name: string } | null;
  designationId?: number | null;
  designation?: { id: number; name: string } | null;
  designationTitle?: string | null;
  managerId?: number | null;
  manager?: { id: number; name: string; email: string } | null;
  salary?: number | null;
  shiftStart?: string | null;
  shiftEnd?: string | null;
  workLocation?: string | null;
  employmentType?: string | null;
  employmentStatus?: string | null;
  dateOfBirth?: string | null;
  bloodGroup?: string | null;
  city?: string | null;
  state?: string | null;
  permanentAddress?: string | null;
  fatherName?: string | null;
  avatarPath?: string | null;
  aadharNumber?: string | null;
  panNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyMobile?: string | null;
  officialMail?: string | null;
  idCardPath?: string | null;
  idCardName?: string | null;
  laptopOrMobile?: string | null;
  assignedClient?: string | null;
  workAssigned?: string | null;
  lastWorkingDate?: string | null;
  handoverName?: string | null;
  handoverDate?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
};

export type EmployeeDetailUser = {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  joiningDate?: string | null;
  isActive: boolean;
  role?: { id: number; name: string };
  employeeProfile?: EmployeeProfileDetails | null;
};

export type EmployeeDetailOptions = {
  departments: Array<{ id: number; name: string }>;
  designations: Array<{ id: number; name: string; departmentId: number | null }>;
  managers: Array<{
    id: number;
    name: string;
    email: string;
    isActive: boolean;
    role?: { id: number; name: string } | null;
  }>;
  roles?: Array<{
    id: number;
    name: string;
    description?: string | null;
  }>;
};
