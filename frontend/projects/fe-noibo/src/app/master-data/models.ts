/**
 * Kiểu dữ liệu miền của fe-noibo, dùng chuỗi literal theo contracts/openapi/master-service.yaml.
 * Client sinh ra dùng TypeScript enum; generated-master-data.api.ts chuyển đổi ở biên, còn màn hình chỉ làm việc với các kiểu này.
 */

export type Realm = 'INTERNAL' | 'PARTNER';
export type UserStatus = 'ACTIVE' | 'DISABLED';
export type Locale = 'vi' | 'en';

export interface UserItem {
  id: string;
  keycloakSub: string;
  realm: Realm;
  email: string;
  fullName?: string;
  locale?: Locale;
  status: UserStatus;
  partnerId?: string | null;
  roles?: string[];
  scopes?: ScopeSetBody;
  version?: number;
}

export interface UserCreateBody {
  realm: Realm;
  email: string;
  fullName: string;
  locale?: Locale;
  partnerId?: string;
}

export interface UserUpdateBody {
  fullName?: string;
  locale?: Locale;
  status?: UserStatus;
}

export interface RoleItem {
  code: string;
  name?: string;
  realm: Realm;
  permissions?: string[];
}

export interface BranchItem {
  countryCode?: string;
  id?: string;
  code: string;
  name: string;
  timezone: string;
  status?: 'ACTIVE' | 'INACTIVE';
  version?: number;
}

/** Thân yêu cầu tạo/sửa chi nhánh (Branch trong contract). Mã không đổi sau khi tạo. */
export interface BranchWriteBody {
  countryCode?: string;
  code: string;
  name: string;
  timezone: string;
  status?: 'ACTIVE' | 'INACTIVE';
}

export type PartnerType = 'SUPPLIER' | 'CUSTOMER' | 'BOTH';
export type PartnerStatus = 'ACTIVE' | 'INACTIVE' | 'ANONYMIZED';

export interface PartnerContact {
  name?: string;
  email?: string;
  phone?: string;
}

export interface PartnerWriteBody {
  code: string;
  name: string;
  country: string;
  type: PartnerType;
  address?: string;
  defaultCurrency?: string;
  taxNo?: string;
  bankAccount?: string;
  contacts?: PartnerContact[];
}

export interface PartnerItem extends PartnerWriteBody {
  id: string;
  status: PartnerStatus;
  version?: number;
}

export interface ProductItem {
  id?: string;
  sku: string;
  name: string;
  unit: string;
  hsCode: string;
  status?: 'ACTIVE' | 'INACTIVE';
  version?: number;
}

export interface CurrencyItem {
  code: string;
  name?: string;
  scale: number;
}

export interface ContractValueLimit {
  currency: string;
  maxContractValue: string;
}

/** Phạm vi của người dùng (ScopeSet). Thay toàn bộ khi lưu. */
export interface ScopeSetBody {
  branchIds?: string[];
  partnerIds?: string[];
  currencies?: string[];
  contractValueLimits?: ContractValueLimit[];
}
