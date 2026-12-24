import type { CustomerFormValues } from "./customer";

export interface CustomerFormOptionItem {
  id: number;
  name: string;
  industry?: string | null;
  email?: string | null;
  phone?: string | null;
  gstin?: string | null;
  panNumber?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  companyId?: number | null;
}

export type CustomerFormProps = {
  /** "create" starts blank; "edit" is pre-filled from `values`. */
  mode: "create" | "edit";
  /** Existing values when editing. */
  values?: CustomerFormValues;
  companies?: CustomerFormOptionItem[];
  contacts?: CustomerFormOptionItem[];
  owners?: CustomerFormOptionItem[];
  onClose: () => void;
  onSubmit: (values: CustomerFormValues) => void;
};
