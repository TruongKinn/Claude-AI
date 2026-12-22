import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import type {
  BranchItem,
  BranchWriteBody,
  CurrencyItem,
  PartnerItem,
  PartnerWriteBody,
  ProductItem,
  RoleItem,
  ScopeSetBody,
  UserCreateBody,
  UserItem,
  UserUpdateBody,
} from './models';
import type {
  CursorPage,
  HsCodeOption,
  MasterDataApi,
  OffsetPage,
  PartnerQuery,
  ProductQuery,
  UserQuery,
  WithEtag,
} from './master-data.api';

type User = UserItem;
type Partner = PartnerItem;
type Product = ProductItem;
type Branch = BranchItem;

/** Dữ liệu mẫu trong bộ nhớ, chỉ để xem giao diện khi chưa có backend. Không chứa thông tin thật. */
const BRANCHES: Branch[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    code: 'HN',
    name: 'Hà Nội',
    timezone: 'Asia/Ho_Chi_Minh',
    status: 'ACTIVE',
    version: 1,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    code: 'HCM',
    name: 'TP. Hồ Chí Minh',
    timezone: 'Asia/Ho_Chi_Minh',
    status: 'ACTIVE',
    version: 1,
  },
];

const PARTNER_A = '10000000-0000-4000-8000-00000000000a';
const PARTNER_B = '10000000-0000-4000-8000-00000000000b';

const USERS: User[] = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    keycloakSub: 'kd-hn',
    realm: 'INTERNAL',
    email: 'kd.hn@example.test',
    fullName: 'Nhân viên kinh doanh HN',
    locale: 'vi',
    status: 'ACTIVE',
    roles: ['NV_KINH_DOANH'],
    version: 1,
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    keycloakSub: 'gd',
    realm: 'INTERNAL',
    email: 'gd@example.test',
    fullName: 'Giám đốc XNK',
    locale: 'vi',
    status: 'ACTIVE',
    roles: ['GIAM_DOC_XNK'],
    version: 1,
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    keycloakSub: 'a-partner',
    realm: 'PARTNER',
    email: 'a.partner@example.test',
    fullName: 'Đối tác A',
    locale: 'en',
    status: 'ACTIVE',
    partnerId: PARTNER_A,
    roles: ['DOI_TAC'],
    version: 1,
  },
];

const PARTNERS: Partner[] = [
  {
    id: PARTNER_A,
    code: 'DT-A',
    name: 'Shenzhen Lotus Trading',
    country: 'CN',
    type: 'SUPPLIER',
    address: 'Shenzhen',
    defaultCurrency: 'USD',
    taxNo: '****1234',
    bankAccount: '****5678',
    contacts: [],
    status: 'ACTIVE',
    version: 1,
  },
  {
    id: PARTNER_B,
    code: 'DT-B',
    name: 'Kyoto Precision Parts',
    country: 'JP',
    type: 'CUSTOMER',
    address: 'Kyoto',
    defaultCurrency: 'JPY',
    taxNo: '****9876',
    contacts: [],
    status: 'ACTIVE',
    version: 1,
  },
];

const PRODUCTS: Product[] = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    sku: 'SP-001',
    name: 'Vòng bi cầu',
    unit: 'Cái',
    hsCode: '8482.10',
    status: 'ACTIVE',
    version: 1,
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    sku: 'SP-002',
    name: 'Bộ điều khiển PLC',
    unit: 'Bộ',
    hsCode: '8537.10',
    status: 'ACTIVE',
    version: 1,
  },
];

const HS_CODES: HsCodeOption[] = [
  { code: '8482.10', description: 'Vòng bi cầu' },
  { code: '8537.10', description: 'Bảng điều khiển có bộ vi xử lý' },
  { code: '8708.29', description: 'Bộ phận và phụ kiện thân xe' },
];

function matches(text: string | null | undefined, q: string | undefined): boolean {
  if (!q) {
    return true;
  }
  return (text ?? '').toLowerCase().includes(q.toLowerCase());
}

function newId(): string {
  return crypto.randomUUID();
}

function etagOf(version: number | undefined): string {
  return `"${version ?? 1}"`;
}

/** Cài đặt mẫu trong bộ nhớ. Ghi là thay đổi tại chỗ, tăng version; mất khi tải lại trang. */
@Injectable()
export class FixtureMasterDataApi implements MasterDataApi {
  private readonly users = structuredClone(USERS);
  private readonly partners = structuredClone(PARTNERS);
  private readonly products = structuredClone(PRODUCTS);
  private readonly branches = structuredClone(BRANCHES);

  listUsers(query: UserQuery): Observable<CursorPage<User>> {
    const items = this.users.filter(
      (u) =>
        (!query.realm || u.realm === query.realm) &&
        (!query.status || u.status === query.status) &&
        (matches(u.fullName, query.q) || matches(u.email, query.q)),
    );
    return of({ items: structuredClone(items), nextCursor: null });
  }

  getUser(id: string): Observable<WithEtag<User>> {
    return this.found(
      this.users.find((u) => u.id === id),
      (u) => ({ value: structuredClone(u), etag: etagOf(u.version) }),
    );
  }

  createUser(body: UserCreateBody, _idempotencyKey: string): Observable<User> {
    const user: User = {
      id: newId(),
      keycloakSub: `fixture-${this.users.length + 1}`,
      realm: body.realm,
      email: body.email,
      fullName: body.fullName,
      locale: body.locale,
      status: 'ACTIVE',
      partnerId: body.partnerId ?? null,
      roles: [],
      version: 1,
    };
    this.users.push(user);
    return of(structuredClone(user));
  }

  updateUser(id: string, etag: string, body: UserUpdateBody): Observable<User> {
    const user = this.users.find((u) => u.id === id);
    if (!user) {
      return this.missing();
    }
    if (etag !== etagOf(user.version)) {
      return throwError(() => new Error('CONFLICT'));
    }
    Object.assign(user, body, { version: (user.version ?? 1) + 1 });
    return of(structuredClone(user));
  }

  setUserRoles(id: string, roles: string[]): Observable<void> {
    const user = this.users.find((u) => u.id === id);
    if (!user) {
      return this.missing();
    }
    user.roles = [...roles];
    return of(undefined);
  }

  setUserScopes(id: string, _scopes: ScopeSetBody): Observable<void> {
    return this.users.some((u) => u.id === id) ? of(undefined) : this.missing();
  }

  listRoles(): Observable<RoleItem[]> {
    return of([
      { code: 'GIAM_DOC_XNK', name: 'Giám đốc XNK', realm: 'INTERNAL' },
      { code: 'NV_KINH_DOANH', name: 'Nhân viên kinh doanh', realm: 'INTERNAL' },
      { code: 'NV_CHUNG_TU', name: 'Nhân viên chứng từ', realm: 'INTERNAL' },
      { code: 'LOGISTICS', name: 'Logistics', realm: 'INTERNAL' },
      { code: 'THU_KHO', name: 'Thủ kho', realm: 'INTERNAL' },
      { code: 'KE_TOAN', name: 'Kế toán', realm: 'INTERNAL' },
      { code: 'HAI_QUAN_XEM', name: 'Hải quan (xem)', realm: 'INTERNAL' },
      { code: 'QUAN_TRI', name: 'Quản trị', realm: 'INTERNAL' },
      { code: 'DOI_TAC', name: 'Đối tác', realm: 'PARTNER' },
    ]);
  }

  listBranches(page: number, size: number): Observable<OffsetPage<Branch>> {
    return of({
      items: structuredClone(this.branches),
      page,
      size,
      totalItems: this.branches.length,
    });
  }

  createBranch(body: BranchWriteBody, _idempotencyKey: string): Observable<Branch> {
    if (this.branches.some((b) => b.code === body.code)) {
      return throwError(() => new Error('DUPLICATE_CODE'));
    }
    const branch: Branch = {
      ...structuredClone(body),
      id: newId(),
      status: body.status ?? 'ACTIVE',
      version: 1,
    };
    this.branches.push(branch);
    return of(structuredClone(branch));
  }

  updateBranch(id: string, etag: string, body: BranchWriteBody): Observable<Branch> {
    const branch = this.branches.find((b) => b.id === id);
    if (!branch) {
      return this.missing();
    }
    if (etag !== etagOf(branch.version)) {
      return throwError(() => new Error('CONFLICT'));
    }
    // Giống backend: mã chi nhánh không đổi sau khi tạo.
    Object.assign(
      branch,
      { name: body.name, timezone: body.timezone, status: body.status ?? branch.status, countryCode: body.countryCode ?? branch.countryCode },
      { version: (branch.version ?? 1) + 1 },
    );
    return of(structuredClone(branch));
  }

  listPartners(query: PartnerQuery): Observable<CursorPage<Partner>> {
    const items = this.partners.filter(
      (p) =>
        (!query.type || p.type === query.type) &&
        (!query.country || p.country === query.country) &&
        (matches(p.name, query.q) || matches(p.code, query.q)),
    );
    return of({ items: structuredClone(items), nextCursor: null });
  }

  getPartner(id: string): Observable<WithEtag<Partner>> {
    return this.found(
      this.partners.find((p) => p.id === id),
      (p) => ({ value: structuredClone(p), etag: etagOf(p.version) }),
    );
  }

  createPartner(body: PartnerWriteBody, _idempotencyKey: string): Observable<Partner> {
    const partner: Partner = {
      ...structuredClone(body),
      id: newId(),
      status: 'ACTIVE',
      version: 1,
    };
    this.partners.push(partner);
    return of(structuredClone(partner));
  }

  updatePartner(id: string, etag: string, body: PartnerWriteBody): Observable<Partner> {
    const partner = this.partners.find((p) => p.id === id);
    if (!partner) {
      return this.missing();
    }
    if (etag !== etagOf(partner.version)) {
      return throwError(() => new Error('CONFLICT'));
    }
    // Giống backend: trường taxNo/bankAccount không gửi lên thì giữ nguyên giá trị cũ.
    const keep = { taxNo: partner.taxNo, bankAccount: partner.bankAccount };
    Object.assign(partner, body, { version: (partner.version ?? 1) + 1 });
    partner.taxNo = body.taxNo ?? keep.taxNo;
    partner.bankAccount = body.bankAccount ?? keep.bankAccount;
    return of(structuredClone(partner));
  }

  listProducts(query: ProductQuery): Observable<CursorPage<Product>> {
    const items = this.products.filter(
      (p) =>
        (!query.hsCode || p.hsCode.startsWith(query.hsCode)) &&
        (matches(p.name, query.q) || matches(p.sku, query.q)),
    );
    return of({ items: structuredClone(items), nextCursor: null });
  }

  createProduct(body: Product, _idempotencyKey: string): Observable<Product> {
    const product: Product = {
      ...structuredClone(body),
      id: newId(),
      status: 'ACTIVE',
      version: 1,
    };
    this.products.push(product);
    return of(structuredClone(product));
  }

  updateProduct(id: string, etag: string, body: Product): Observable<Product> {
    const product = this.products.find((p) => p.id === id);
    if (!product) {
      return this.missing();
    }
    if (etag !== etagOf(product.version)) {
      return throwError(() => new Error('CONFLICT'));
    }
    Object.assign(product, body, { id, version: (product.version ?? 1) + 1 });
    return of(structuredClone(product));
  }

  listCurrencies(): Observable<CurrencyItem[]> {
    return of([
      { code: 'VND', name: 'Đồng', scale: 0 },
      { code: 'USD', name: 'Đô la Mỹ', scale: 2 },
      { code: 'EUR', name: 'Euro', scale: 2 },
      { code: 'JPY', name: 'Yên Nhật', scale: 0 },
    ]);
  }

  listHsCodes(q: string, size: number): Observable<OffsetPage<HsCodeOption>> {
    const items = HS_CODES.filter((h) => matches(h.code, q) || matches(h.description, q)).slice(
      0,
      size,
    );
    return of({ items, page: 0, size, totalItems: items.length });
  }

  private found<T, R>(item: T | undefined, map: (item: T) => R): Observable<R> {
    return item ? of(map(item)) : this.missing();
  }

  private missing<T>(): Observable<T> {
    return throwError(() => new Error('NOT_FOUND'));
  }
}
