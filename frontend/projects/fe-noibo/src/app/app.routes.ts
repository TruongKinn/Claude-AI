import { Routes } from '@angular/router';
import { modalRoute } from './shared/form-modal.component';
import { permissionGuard } from 'shared-ui';
import { authGuard } from './auth/auth.guard';
import { ForbiddenPageComponent } from './auth/forbidden.page';
import { LoginCallbackComponent } from './auth/login-callback.component';
import { UserFormComponent } from './admin/users/user-form.component';
import { UserListComponent } from './admin/users/user-list.component';
import { BranchFormComponent } from './catalog/branches/branch-form.component';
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
        path: 'documents',
        loadChildren: () =>
          import('./logistics/documents/document.routes').then((m) => m.DOCUMENT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['document:read'] },
      },
      {
        path: 'shipments',
        loadChildren: () =>
          import('./logistics/shipments/shipment.routes').then((m) => m.SHIPMENT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['shipment:read'] },
      },
      // Rủi ro phí lưu container và lưu bãi (logistics-service)
      {
        path: 'storage-risks',
        loadComponent: () =>
          import('./logistics/shipments/storage-risk-list.component').then(
            (m) => m.StorageRiskListComponent,
          ),
        title: 'Phí lưu container',
        canActivate: [permissionGuard],
        data: { permissions: ['shipment:read'] },
      },
      {
        path: 'inventory',
        loadChildren: () =>
          import('./logistics/warehouse/stock.routes').then((m) => m.STOCK_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['stock:read'] },
      },

      // Hợp đồng (trade-service)
      {
        path: 'contracts',
        loadComponent: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        title: 'Hợp đồng',
        canActivate: [permissionGuard],
        data: { permissions: ['contract:read'] },
      },
      modalRoute({
        path: 'contracts/new',
        title: 'Tạo hợp đồng',
        perms: ['contract:create'],
        listPath: '/contracts',
        list: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        form: () =>
          import('./trade/contracts/contract-form.component').then((m) => m.ContractFormComponent),
        width: 920,
      }),
      modalRoute({
        path: 'contracts/:id/edit',
        title: 'Sửa hợp đồng',
        perms: ['contract:update'],
        listPath: '/contracts',
        list: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        form: () =>
          import('./trade/contracts/contract-form.component').then((m) => m.ContractFormComponent),
        width: 920,
      }),
      modalRoute({
        path: 'contracts/:id',
        title: 'Chi tiết hợp đồng',
        perms: ['contract:read'],
        listPath: '/contracts',
        list: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        form: () =>
          import('./trade/contracts/contract-detail.component').then(
            (m) => m.ContractDetailComponent,
          ),
        width: 1100,
        detail: true,
      }),

      // Thư tín dụng (trade-service)
      {
        path: 'letters-of-credit',
        loadComponent: () => import('./trade/lc/lc-list.component').then((m) => m.LcListComponent),
        title: 'Thư tín dụng (L/C)',
        canActivate: [permissionGuard],
        data: { permissions: ['lc:read'] },
      },
      modalRoute({
        path: 'letters-of-credit/new',
        title: 'Tạo L/C',
        perms: ['lc:manage'],
        listPath: '/letters-of-credit',
        list: () => import('./trade/lc/lc-list.component').then((m) => m.LcListComponent),
        form: () => import('./trade/lc/lc-form.component').then((m) => m.LcFormComponent),
        width: 920,
      }),
      modalRoute({
        path: 'letters-of-credit/:id/edit',
        title: 'Sửa L/C',
        perms: ['lc:manage'],
        listPath: '/letters-of-credit',
        list: () => import('./trade/lc/lc-list.component').then((m) => m.LcListComponent),
        form: () => import('./trade/lc/lc-form.component').then((m) => m.LcFormComponent),
        width: 920,
      }),
      modalRoute({
        path: 'letters-of-credit/:id',
        title: 'Chi tiết L/C',
        perms: ['lc:read'],
        listPath: '/letters-of-credit',
        list: () => import('./trade/lc/lc-list.component').then((m) => m.LcListComponent),
        form: () => import('./trade/lc/lc-detail.component').then((m) => m.LcDetailComponent),
        width: 1100,
        detail: true,
      }),

      // Đơn hàng (trade-service)
      {
        path: 'orders',
        loadComponent: () =>
          import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        title: 'Đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['order:read'] },
      },
      // Nhập loạt từ XLSX: đặt trước orders/:id để "nhap" không bị coi là mã đơn
      {
        path: 'orders/import',
        loadComponent: () =>
          import('./trade/orders/order-import.component').then((m) => m.OrderImportComponent),
        title: 'Nhập đơn hàng từ XLSX',
        canActivate: [permissionGuard],
        data: { permissions: ['order:import'] },
      },
      modalRoute({
        path: 'orders/new',
        title: 'Tạo đơn hàng',
        perms: ['order:create'],
        listPath: '/orders',
        list: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        form: () => import('./trade/orders/order-form.component').then((m) => m.OrderFormComponent),
        width: 1000,
      }),
      modalRoute({
        path: 'orders/:id/edit',
        title: 'Sửa đơn hàng',
        perms: ['order:update'],
        listPath: '/orders',
        list: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        form: () => import('./trade/orders/order-form.component').then((m) => m.OrderFormComponent),
        width: 1000,
      }),
      modalRoute({
        path: 'orders/:id',
        title: 'Chi tiết đơn hàng',
        perms: ['order:read'],
        listPath: '/orders',
        list: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        form: () =>
          import('./trade/orders/order-detail.component').then((m) => m.OrderDetailComponent),
        width: 1100,
        detail: true,
      }),
      // Tài chính (finance-service và biểu thuế của master-service): tải lười theo khu vực
      {
        path: 'ledger',
        loadChildren: () => import('./finance/ledger/ledger.routes').then((m) => m.LEDGER_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'order-profits',
        loadChildren: () => import('./finance/costs/profit.routes').then((m) => m.PROFIT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'exchange-rates',
        loadChildren: () => import('./finance/rates/rate.routes').then((m) => m.RATE_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'hs-codes',
        loadChildren: () => import('./finance/tax/tax.routes').then((m) => m.TAX_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['tax:read'] },
      },
      // Báo cáo lớn (report-jobs) và tìm kiếm toàn hệ thống (search): cùng quyền report:view theo contract
      {
        path: 'reports',
        loadComponent: () =>
          import('./reports/report-center.component').then((m) => m.ReportCenterComponent),
        title: 'Báo cáo',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },
      // Trợ lý XNK (hỏi đáp chỉ đọc): cùng quyền report:view với tìm kiếm
      {
        path: 'assistant',
        loadComponent: () =>
          import('./assistant/assistant.component').then((m) => m.AssistantComponent),
        title: 'Trợ lý XNK',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },
      {
        path: 'search',
        loadComponent: () =>
          import('./search/search-page.component').then((m) => m.SearchPageComponent),
        title: 'Tìm kiếm',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },

      // Đối tác
      {
        path: 'partners',
        component: PartnerListComponent,
        title: 'Đối tác',
        canActivate: [permissionGuard],
        data: { permissions: ['partner:read'] },
      },
      modalRoute({
        path: 'partners/new',
        title: 'Thêm đối tác',
        perms: ['partner:manage'],
        listPath: '/partners',
        list: async () => PartnerListComponent,
        form: async () => PartnerFormComponent,
      }),
      modalRoute({
        path: 'partners/:id',
        title: 'Chi tiết đối tác',
        perms: ['partner:read'],
        listPath: '/partners',
        list: async () => PartnerListComponent,
        form: async () => PartnerFormComponent,
      }),

      // Chi nhánh (GET /branches dùng partner:read theo contract, phạm vi BRANCH)
      {
        path: 'branches',
        component: BranchListComponent,
        title: 'Chi nhánh',
        canActivate: [permissionGuard],
        data: { permissions: ['partner:read'] },
      },
      modalRoute({
        path: 'branches/new',
        title: 'Thêm chi nhánh',
        perms: ['branch:manage'],
        listPath: '/branches',
        list: async () => BranchListComponent,
        form: async () => BranchFormComponent,
      }),
      modalRoute({
        path: 'branches/:id',
        title: 'Sửa chi nhánh',
        perms: ['branch:manage'],
        listPath: '/branches',
        list: async () => BranchListComponent,
        form: async () => BranchFormComponent,
      }),

      // Sản phẩm
      {
        path: 'products',
        component: ProductListComponent,
        title: 'Sản phẩm',
        canActivate: [permissionGuard],
        data: { permissions: ['product:read'] },
      },
      modalRoute({
        path: 'products/new',
        title: 'Thêm sản phẩm',
        perms: ['product:manage'],
        listPath: '/products',
        list: async () => ProductListComponent,
        form: async () => ProductFormComponent,
      }),
      modalRoute({
        path: 'products/:id',
        title: 'Chi tiết sản phẩm',
        perms: ['product:read'],
        listPath: '/products',
        list: async () => ProductListComponent,
        form: async () => ProductFormComponent,
      }),

      // AI tự duyệt đơn: xem quyết định của AI, bật/tắt theo chi nhánh, khung giá, hủy duyệt. Giám đốc XNK.
      {
        path: 'ai-approval',
        loadComponent: () =>
          import('./admin/ai-approval/ai-approval.component').then(
            (m) => m.AiApprovalPageComponent,
          ),
        title: 'AI tự duyệt đơn',
        canActivate: [permissionGuard],
        data: { permissions: ['ai_approval:read'] },
      },

      // Job định kỳ (quản trị): danh sách, lịch sử, chạy ngay. Chỉ QUAN_TRI (user:manage).
      {
        path: 'scheduled-jobs',
        loadComponent: () =>
          import('./admin/jobs/job-list.component').then((m) => m.JobListComponent),
        title: 'Job định kỳ',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Bảo mật đăng nhập (quản trị): công tắc OTP cho realm nội bộ và đối tác. Chỉ QUAN_TRI (user:manage).
      {
        path: 'security',
        loadComponent: () =>
          import('./admin/security/otp-security.component').then((m) => m.OtpSecurityPageComponent),
        title: 'Bảo mật đăng nhập',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Mã hóa dữ liệu tiền (quản trị): khóa, tiến độ mã hóa, xoay khóa, thử mã hóa/giải mã. Chỉ QUAN_TRI (user:manage).
      {
        path: 'encryption',
        loadComponent: () =>
          import('./admin/crypto/crypto-admin.component').then((m) => m.CryptoAdminPageComponent),
        title: 'Mã hóa dữ liệu',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // API common (quản trị): client và khóa, bật/tắt và giới hạn từng API, nhật ký gọi API. Chỉ user:manage.
      {
        path: 'api-common',
        loadComponent: () =>
          import('./admin/common-api/common-api-admin.component').then(
            (m) => m.CommonApiAdminPageComponent,
          ),
        title: 'API common',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Tài liệu hệ thống (quản trị): giao diện và toàn hệ thống. Chỉ QUAN_TRI (user:manage).
      {
        path: 'help',
        loadComponent: () =>
          import('./pages/system-docs.page').then((m) => m.SystemDocsPageComponent),
        title: 'Tài liệu hệ thống',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Tiến độ dự án: roadmap do agent cập nhật, quản trị viên duyệt. Chỉ QUAN_TRI (user:manage).
      {
        path: 'roadmap',
        loadComponent: () =>
          import('./admin/roadmap/roadmap-page.component').then((m) => m.RoadmapPageComponent),
        title: 'Tiến độ dự án',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Người dùng (quản trị)
      {
        path: 'users',
        component: UserListComponent,
        title: 'Người dùng',
        canActivate: [permissionGuard],
        data: { permissions: ['user:read'] },
      },
      modalRoute({
        path: 'users/new',
        title: 'Thêm người dùng',
        perms: ['user:manage'],
        listPath: '/users',
        list: async () => UserListComponent,
        form: async () => UserFormComponent,
      }),
      modalRoute({
        path: 'users/:id',
        title: 'Chi tiết người dùng',
        perms: ['user:read'],
        listPath: '/users',
        list: async () => UserListComponent,
        form: async () => UserFormComponent,
      }),
    ],
  },
  { path: '**', redirectTo: '' },
];
