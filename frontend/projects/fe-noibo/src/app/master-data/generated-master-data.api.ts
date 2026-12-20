import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { MasterService } from 'api-client';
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

/**
 * Cài đặt thật: gọi client sinh từ contracts/openapi/master-service.yaml.
 * Client dùng TypeScript enum; giá trị chuỗi trùng khớp nên ép kiểu ở biên là an toàn. Lỗi HTTP đi qua problemDetailsInterceptor.
 */
@Injectable()
export class GeneratedMasterDataApi implements MasterDataApi {
  private readonly users = inject(MasterService.UsersApi);
  private readonly catalog = inject(MasterService.CatalogApi);

  listUsers(query: UserQuery): Observable<CursorPage<UserItem>> {
    return this.users
      .listUsers({ ...query })
      .pipe(map((page) => ({ items: page.items, nextCursor: page.nextCursor ?? null })));
  }

  getUser(id: string): Observable<WithEtag<UserItem>> {
    return this.users
      .getUser({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as UserItem, etag: res.headers.get('ETag') })));
  }

  createUser(body: UserCreateBody, idempotencyKey: string): Observable<UserItem> {
    return this.users.createUser({ idempotencyKey, userCreate: body as MasterService.UserCreate });
  }

  updateUser(id: string, etag: string, body: UserUpdateBody): Observable<UserItem> {
    return this.users.updateUser({
      id,
      ifMatch: etag,
      userUpdate: body as MasterService.UserUpdate,
    });
  }

  setUserRoles(id: string, roles: string[]): Observable<void> {
    return this.users
      .setUserRoles({ id, setUserRolesRequest: { roles } })
      .pipe(map((): void => undefined));
  }

  setUserScopes(id: string, scopes: ScopeSetBody): Observable<void> {
    return this.users
      .setUserScopes({ id, scopeSet: scopes as MasterService.ScopeSet })
      .pipe(map((): void => undefined));
  }

  listRoles(): Observable<RoleItem[]> {
    return this.users.listRoles();
  }

  listBranches(page: number, size: number): Observable<OffsetPage<BranchItem>> {
    return this.catalog.listBranches({ page, size });
  }

  createBranch(body: BranchWriteBody, idempotencyKey: string): Observable<BranchItem> {
    return this.catalog.createBranch({ idempotencyKey, branch: body as MasterService.Branch });
  }

  updateBranch(id: string, etag: string, body: BranchWriteBody): Observable<BranchItem> {
    return this.catalog.updateBranch({ id, ifMatch: etag, branch: body as MasterService.Branch });
  }

  listPartners(query: PartnerQuery): Observable<CursorPage<PartnerItem>> {
    return this.catalog
      .listPartners({ ...query })
      .pipe(map((page) => ({ items: page.items, nextCursor: page.nextCursor ?? null })));
  }

  getPartner(id: string): Observable<WithEtag<PartnerItem>> {
    return this.catalog
      .getPartner({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as PartnerItem, etag: res.headers.get('ETag') })));
  }

  createPartner(body: PartnerWriteBody, idempotencyKey: string): Observable<PartnerItem> {
    return this.catalog.createPartner({
      idempotencyKey,
      partnerWrite: body as MasterService.PartnerWrite,
    });
  }

  updatePartner(id: string, etag: string, body: PartnerWriteBody): Observable<PartnerItem> {
    return this.catalog.updatePartner({
      id,
      ifMatch: etag,
      partnerWrite: body as MasterService.PartnerWrite,
    });
  }

  listProducts(query: ProductQuery): Observable<CursorPage<ProductItem>> {
    return this.catalog
      .listProducts({ ...query })
      .pipe(map((page) => ({ items: page.items, nextCursor: page.nextCursor ?? null })));
  }

  createProduct(body: ProductItem, idempotencyKey: string): Observable<ProductItem> {
    return this.catalog.createProduct({ idempotencyKey, product: body as MasterService.Product });
  }

  updateProduct(id: string, etag: string, body: ProductItem): Observable<ProductItem> {
    return this.catalog.updateProduct({
      id,
      ifMatch: etag,
      product: body as MasterService.Product,
    });
  }

  listCurrencies(): Observable<CurrencyItem[]> {
    return this.catalog.listCurrencies();
  }

  listHsCodes(q: string, size: number): Observable<OffsetPage<HsCodeOption>> {
    return this.catalog.listHsCodes({ q, size, page: 0 }).pipe(
      map((page) => ({
        items: page.items.map((h) => ({ code: h.code ?? '', description: h.description })),
        page: page.page,
        size: page.size,
        totalItems: page.totalItems,
      })),
    );
  }
}
