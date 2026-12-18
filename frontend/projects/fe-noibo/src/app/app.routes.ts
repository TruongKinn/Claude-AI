import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { authGuard } from './auth/auth.guard';
import { ForbiddenPageComponent } from './auth/forbidden.page';
import { LoginCallbackComponent } from './auth/login-callback.component';
import { UserFormComponent } from './admin/users/user-form.component';
import { UserListComponent } from './admin/users/user-list.component';
import { BranchListComponent } from './catalog/branches/branch-list.component';
import { PartnerFormComponent } from './catalog/partners/partner-form.component';
import { PartnerListComponent } from './catalog/partners/partner-list.component';
import { ProductFormComponent } from './catalog/products/product-form.component';
import { ProductListComponent } from './catalog/products/product-list.component';
import { OverviewPageComponent } from './pages/overview.page';

/**
 * Mọi màn hình (trừ callback và forbidden) đều cần đăng nhập. Màn hình có quyền khai báo trong data.permissions;
 * permissionGuard (shared-ui) chuyển về /forbidden khi thiếu quyền; chỉ là lớp giao diện, backend vẫn trả 403.
 */
export const routes: Routes = [
  { path: 'callback', component: LoginCallbackComponent, title: 'Đăng nhập' },
  { path: 'forbidden', component: ForbiddenPageComponent, title: 'Không có quyền' },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', component: OverviewPageComponent, title: 'Tổng quan' },
      // Chứng từ, lô hàng, kho (logistics-service): mỗi khu vực tải lười kèm cổng dữ liệu của mình
      {
        path: 'chung-tu',
        loadChildren: () => import('./logistics/documents/document.routes').then((m) => m.DOCUMENT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['document:read'] },
      },
      {
        path: 'lo-hang',
        loadChildren: () => import('./logistics/shipments/shipment.routes').then((m) => m.SHIPMENT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['shipment:read'] },
      },
      {
        path: 'ton-kho',
        loadChildren: () => import('./logistics/warehouse/stock.routes').then((m) => m.STOCK_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['stock:read'] },
      },

      // Hợp đồng (trade-service)
      {
        path: 'hop-dong',
        loadComponent: () => import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        title: 'Hợp đồng',
        canActivate: [permissionGuard],
        data: { permissions: ['contract:read'] },
      },
      {
        path: 'hop-dong/moi',
        loadComponent: () => import('./trade/contracts/contract-form.component').then((m) => m.ContractFormComponent),
        title: 'Tạo hợp đồng',
        canActivate: [permissionGuard],
        data: { permissions: ['contract:create'] },
      },
      {
        path: 'hop-dong/:id/sua',
        loadComponent: () => import('./trade/contracts/contract-form.component').then((m) => m.ContractFormComponent),
        title: 'Sửa hợp đồng',
        canActivate: [permissionGuard],
        data: { permissions: ['contract:update'] },
      },
      {
        path: 'hop-dong/:id',
        loadComponent: () => import('./trade/contracts/contract-detail.component').then((m) => m.ContractDetailComponent),
        title: 'Chi tiết hợp đồng',
        canActivate: [permissionGuard],
        data: { permissions: ['contract:read'] },
      },

      // Đơn hàng (trade-service)
      {
        path: 'don-hang',
        loadComponent: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        title: 'Đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['order:read'] },
      },
      // Nhập loạt từ XLSX: đặt trước don-hang/:id để "nhap" không bị coi là mã đơn
      {
        path: 'don-hang/nhap',
        loadComponent: () => import('./trade/orders/order-import.component').then((m) => m.OrderImportComponent),
        title: 'Nhập đơn hàng từ XLSX',
        canActivate: [permissionGuard],
        data: { permissions: ['order:import'] },
      },
      {
        path: 'don-hang/moi',
        loadComponent: () => import('./trade/orders/order-form.component').then((m) => m.OrderFormComponent),
        title: 'Tạo đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['order:create'] },
      },
      {
        path: 'don-hang/:id/sua',
        loadComponent: () => import('./trade/orders/order-form.component').then((m) => m.OrderFormComponent),
        title: 'Sửa đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['order:update'] },
      },
      {
        path: 'don-hang/:id',
        loadComponent: () => import('./trade/orders/order-detail.component').then((m) => m.OrderDetailComponent),
        title: 'Chi tiết đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['order:read'] },
      },
      // Tài chính (finance-service và biểu thuế của master-service): tải lười theo khu vực
      {
        path: 'cong-no',
        loadChildren: () => import('./finance/ledger/ledger.routes').then((m) => m.LEDGER_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'ty-gia',
        loadChildren: () => import('./finance/rates/rate.routes').then((m) => m.RATE_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'ma-hs',
        loadChildren: () => import('./finance/tax/tax.routes').then((m) => m.TAX_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['tax:read'] },
      },
      // Báo cáo lớn (report-jobs) và tìm kiếm toàn hệ thống (search): cùng quyền report:view theo contract
      {
        path: 'bao-cao',
        loadComponent: () => import('./reports/report-center.component').then((m) => m.ReportCenterComponent),
        title: 'Báo cáo',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },
      {
        path: 'tim-kiem',
        loadComponent: () => import('./search/search-page.component').then((m) => m.SearchPageComponent),
        title: 'Tìm kiếm',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },

      // Đối tác
      {
        path: 'doi-tac',
        component: PartnerListComponent,
        title: 'Đối tác',
        canActivate: [permissionGuard],
        data: { permissions: ['partner:read'] },
      },
      {
        path: 'doi-tac/moi',
        component: PartnerFormComponent,
        title: 'Thêm đối tác',
        canActivate: [permissionGuard],
        data: { permissions: ['partner:manage'] },
      },
      {
        path: 'doi-tac/:id',
        component: PartnerFormComponent,
        title: 'Chi tiết đối tác',
        canActivate: [permissionGuard],
        data: { permissions: ['partner:read'] },
      },

      // Chi nhánh (GET /branches dùng partner:read theo contract, phạm vi BRANCH)
      {
        path: 'chi-nhanh',
        component: BranchListComponent,
        title: 'Chi nhánh',
        canActivate: [permissionGuard],
        data: { permissions: ['partner:read'] },
      },

      // Sản phẩm
      {
        path: 'san-pham',
        component: ProductListComponent,
        title: 'Sản phẩm',
        canActivate: [permissionGuard],
        data: { permissions: ['product:read'] },
      },
      {
        path: 'san-pham/moi',
        component: ProductFormComponent,
        title: 'Thêm sản phẩm',
        canActivate: [permissionGuard],
        data: { permissions: ['product:manage'] },
      },
      {
        path: 'san-pham/:id',
        component: ProductFormComponent,
        title: 'Chi tiết sản phẩm',
        canActivate: [permissionGuard],
        data: { permissions: ['product:read'] },
      },

      // Người dùng (quản trị)
      {
        path: 'nguoi-dung',
        component: UserListComponent,
        title: 'Người dùng',
        canActivate: [permissionGuard],
        data: { permissions: ['user:read'] },
      },
      {
        path: 'nguoi-dung/moi',
        component: UserFormComponent,
        title: 'Thêm người dùng',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },
      {
        path: 'nguoi-dung/:id',
        component: UserFormComponent,
        title: 'Chi tiết người dùng',
        canActivate: [permissionGuard],
        data: { permissions: ['user:read'] },
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
