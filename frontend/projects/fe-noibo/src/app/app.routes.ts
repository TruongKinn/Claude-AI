import { Routes } from '@angular/router';
import { modalRoute } from './shared/form-modal.component';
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
        loadChildren: () =>
          import('./logistics/documents/document.routes').then((m) => m.DOCUMENT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['document:read'] },
      },
      {
        path: 'lo-hang',
        loadChildren: () =>
          import('./logistics/shipments/shipment.routes').then((m) => m.SHIPMENT_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['shipment:read'] },
      },
      {
        path: 'ton-kho',
        loadChildren: () =>
          import('./logistics/warehouse/stock.routes').then((m) => m.STOCK_ROUTES),
        canActivate: [permissionGuard],
        data: { permissions: ['stock:read'] },
      },

      // Hợp đồng (trade-service)
      {
        path: 'hop-dong',
        loadComponent: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        title: 'Hợp đồng',
        canActivate: [permissionGuard],
        data: { permissions: ['contract:read'] },
      },
      modalRoute({
        path: 'hop-dong/moi',
        title: 'Tạo hợp đồng',
        perms: ['contract:create'],
        listPath: '/hop-dong',
        list: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        form: () =>
          import('./trade/contracts/contract-form.component').then((m) => m.ContractFormComponent),
        width: 920,
      }),
      modalRoute({
        path: 'hop-dong/:id/sua',
        title: 'Sửa hợp đồng',
        perms: ['contract:update'],
        listPath: '/hop-dong',
        list: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        form: () =>
          import('./trade/contracts/contract-form.component').then((m) => m.ContractFormComponent),
        width: 920,
      }),
      modalRoute({
        path: 'hop-dong/:id',
        title: 'Chi tiết hợp đồng',
        perms: ['contract:read'],
        listPath: '/hop-dong',
        list: () =>
          import('./trade/contracts/contract-list.component').then((m) => m.ContractListComponent),
        form: () =>
          import('./trade/contracts/contract-detail.component').then(
            (m) => m.ContractDetailComponent,
          ),
        width: 1100,
        detail: true,
      }),

      // Đơn hàng (trade-service)
      {
        path: 'don-hang',
        loadComponent: () =>
          import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        title: 'Đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['order:read'] },
      },
      // Nhập loạt từ XLSX: đặt trước don-hang/:id để "nhap" không bị coi là mã đơn
      {
        path: 'don-hang/nhap',
        loadComponent: () =>
          import('./trade/orders/order-import.component').then((m) => m.OrderImportComponent),
        title: 'Nhập đơn hàng từ XLSX',
        canActivate: [permissionGuard],
        data: { permissions: ['order:import'] },
      },
      modalRoute({
        path: 'don-hang/moi',
        title: 'Tạo đơn hàng',
        perms: ['order:create'],
        listPath: '/don-hang',
        list: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        form: () => import('./trade/orders/order-form.component').then((m) => m.OrderFormComponent),
        width: 1000,
      }),
      modalRoute({
        path: 'don-hang/:id/sua',
        title: 'Sửa đơn hàng',
        perms: ['order:update'],
        listPath: '/don-hang',
        list: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        form: () => import('./trade/orders/order-form.component').then((m) => m.OrderFormComponent),
        width: 1000,
      }),
      modalRoute({
        path: 'don-hang/:id',
        title: 'Chi tiết đơn hàng',
        perms: ['order:read'],
        listPath: '/don-hang',
        list: () => import('./trade/orders/order-list.component').then((m) => m.OrderListComponent),
        form: () =>
          import('./trade/orders/order-detail.component').then((m) => m.OrderDetailComponent),
        width: 1100,
        detail: true,
      }),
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
        loadComponent: () =>
          import('./reports/report-center.component').then((m) => m.ReportCenterComponent),
        title: 'Báo cáo',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },
      // Trợ lý XNK (hỏi đáp chỉ đọc): cùng quyền report:view với tìm kiếm
      {
        path: 'tro-ly',
        loadComponent: () =>
          import('./assistant/assistant.component').then((m) => m.AssistantComponent),
        title: 'Trợ lý XNK',
        canActivate: [permissionGuard],
        data: { permissions: ['report:view'] },
      },
      {
        path: 'tim-kiem',
        loadComponent: () =>
          import('./search/search-page.component').then((m) => m.SearchPageComponent),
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
      modalRoute({
        path: 'doi-tac/moi',
        title: 'Thêm đối tác',
        perms: ['partner:manage'],
        listPath: '/doi-tac',
        list: async () => PartnerListComponent,
        form: async () => PartnerFormComponent,
      }),
      modalRoute({
        path: 'doi-tac/:id',
        title: 'Chi tiết đối tác',
        perms: ['partner:read'],
        listPath: '/doi-tac',
        list: async () => PartnerListComponent,
        form: async () => PartnerFormComponent,
      }),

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
      modalRoute({
        path: 'san-pham/moi',
        title: 'Thêm sản phẩm',
        perms: ['product:manage'],
        listPath: '/san-pham',
        list: async () => ProductListComponent,
        form: async () => ProductFormComponent,
      }),
      modalRoute({
        path: 'san-pham/:id',
        title: 'Chi tiết sản phẩm',
        perms: ['product:read'],
        listPath: '/san-pham',
        list: async () => ProductListComponent,
        form: async () => ProductFormComponent,
      }),

      // AI tự duyệt đơn: xem quyết định của AI, bật/tắt theo chi nhánh, khung giá, hủy duyệt. Giám đốc XNK.
      {
        path: 'ai-tu-duyet',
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
        path: 'job-dinh-ky',
        loadComponent: () =>
          import('./admin/jobs/job-list.component').then((m) => m.JobListComponent),
        title: 'Job định kỳ',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Bảo mật đăng nhập (quản trị): công tắc OTP cho realm nội bộ và đối tác. Chỉ QUAN_TRI (user:manage).
      {
        path: 'bao-mat',
        loadComponent: () =>
          import('./admin/security/otp-security.component').then((m) => m.OtpSecurityPageComponent),
        title: 'Bảo mật đăng nhập',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Mã hóa dữ liệu tiền (quản trị): khóa, tiến độ mã hóa, xoay khóa, thử mã hóa/giải mã. Chỉ QUAN_TRI (user:manage).
      {
        path: 'ma-hoa',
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
        path: 'tai-lieu',
        loadComponent: () =>
          import('./pages/system-docs.page').then((m) => m.SystemDocsPageComponent),
        title: 'Tài liệu hệ thống',
        canActivate: [permissionGuard],
        data: { permissions: ['user:manage'] },
      },

      // Người dùng (quản trị)
      {
        path: 'nguoi-dung',
        component: UserListComponent,
        title: 'Người dùng',
        canActivate: [permissionGuard],
        data: { permissions: ['user:read'] },
      },
      modalRoute({
        path: 'nguoi-dung/moi',
        title: 'Thêm người dùng',
        perms: ['user:manage'],
        listPath: '/nguoi-dung',
        list: async () => UserListComponent,
        form: async () => UserFormComponent,
      }),
      modalRoute({
        path: 'nguoi-dung/:id',
        title: 'Chi tiết người dùng',
        perms: ['user:read'],
        listPath: '/nguoi-dung',
        list: async () => UserListComponent,
        form: async () => UserFormComponent,
      }),
    ],
  },
  { path: '**', redirectTo: '' },
];
