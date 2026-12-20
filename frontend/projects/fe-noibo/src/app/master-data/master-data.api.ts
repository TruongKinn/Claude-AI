import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  BranchItem,
  BranchWriteBody,
  CurrencyItem,
  PartnerItem,
  PartnerType,
  PartnerWriteBody,
  ProductItem,
  Realm,
  RoleItem,
  ScopeSetBody,
  UserCreateBody,
  UserItem,
  UserStatus,
  UserUpdateBody,
} from './models';

/** Trả về giá trị kèm ETag (version) để gửi lại trong If-Match khi sửa. */
export interface WithEtag<T> {
  value: T;
  etag: string | null;
}

/** Trang phân trang theo con trỏ (api-conventions mục 4). */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

/** Trang phân trang theo số trang (bắt đầu từ 0). */
export interface OffsetPage<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
}

export interface UserQuery {
  realm?: Realm;
  status?: UserStatus;
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface PartnerQuery {
  type?: PartnerType;
  country?: string;
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface ProductQuery {
  hsCode?: string;
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface HsCodeOption {
  code: string;
  description?: string;
}

/**
 * Cổng dữ liệu danh mục và người dùng cho fe-noibo.
 * Hai cài đặt: GeneratedMasterDataApi (gọi api-client theo contract) và FixtureMasterDataApi (dữ liệu mẫu trong bộ nhớ).
 * Chọn bằng <meta name="xnk-data-source" content="api | fixture"> trong index.html.
 * Khóa idempotency (khi tạo) do người gọi giữ và truyền vào để lần thử lại dùng cùng khóa.
 */
export interface MasterDataApi {
  listUsers(query: UserQuery): Observable<CursorPage<UserItem>>;
  getUser(id: string): Observable<WithEtag<UserItem>>;
  createUser(body: UserCreateBody, idempotencyKey: string): Observable<UserItem>;
  updateUser(id: string, etag: string, body: UserUpdateBody): Observable<UserItem>;
  setUserRoles(id: string, roles: string[]): Observable<void>;
  setUserScopes(id: string, scopes: ScopeSetBody): Observable<void>;
  listRoles(): Observable<RoleItem[]>;

  listBranches(page: number, size: number): Observable<OffsetPage<BranchItem>>;
  createBranch(body: BranchWriteBody, idempotencyKey: string): Observable<BranchItem>;
  updateBranch(id: string, etag: string, body: BranchWriteBody): Observable<BranchItem>;

  listPartners(query: PartnerQuery): Observable<CursorPage<PartnerItem>>;
  getPartner(id: string): Observable<WithEtag<PartnerItem>>;
  createPartner(body: PartnerWriteBody, idempotencyKey: string): Observable<PartnerItem>;
  updatePartner(id: string, etag: string, body: PartnerWriteBody): Observable<PartnerItem>;

  listProducts(query: ProductQuery): Observable<CursorPage<ProductItem>>;
  createProduct(body: ProductItem, idempotencyKey: string): Observable<ProductItem>;
  updateProduct(id: string, etag: string, body: ProductItem): Observable<ProductItem>;

  listCurrencies(): Observable<CurrencyItem[]>;
  listHsCodes(q: string, size: number): Observable<OffsetPage<HsCodeOption>>;
}

export const MASTER_DATA_API = new InjectionToken<MasterDataApi>('MASTER_DATA_API');
