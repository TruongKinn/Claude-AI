import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { PARTNER_PERMISSIONS } from './access/partner-access';
import { partnerAuthGuard } from './auth/partner-auth.guard';
import { PartnerForbiddenComponent } from './auth/partner-forbidden.component';
import { PartnerLocalNoticeComponent } from './auth/partner-local-notice.component';
import { PartnerLoginCallbackComponent } from './auth/partner-login-callback.component';
import { PartnerLayoutComponent } from './layout/partner-layout.component';
import { modalRoute } from './layout/form-modal.component';

/**
 * Cổng đối tác (realm xnk-partner). Mọi màn hình, trừ callback và forbidden, nằm trong khung đối tác và cần đăng nhập.
 * Màn hình khai báo quyền trong data.permissions; permissionGuard chỉ là lớp giao diện, backend trả 403 khi thiếu quyền.
 * Các màn hình tải lười để giữ bundle ban đầu nhỏ.
 */
export const routes: Routes = [
  { path: 'local-notice', component: PartnerLocalNoticeComponent, title: 'Chạy cục bộ' },
  { path: 'callback', component: PartnerLoginCallbackComponent, title: 'Đang đăng nhập' },
  { path: 'forbidden', component: PartnerForbiddenComponent, title: 'Không có quyền truy cập' },
  {
    path: '',
    component: PartnerLayoutComponent,
    canActivate: [partnerAuthGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/overview.component').then((m) => m.OverviewComponent),
        title: 'Tổng quan',
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./orders/partner-order-list.component').then((m) => m.PartnerOrderListComponent),
        title: 'Đơn hàng',
        canActivate: [permissionGuard],
        data: { permissions: [PARTNER_PERMISSIONS.orderRead] },
      },
      modalRoute({
        path: 'orders/:id',
        title: 'Chi tiết đơn hàng',
        perms: [PARTNER_PERMISSIONS.orderRead],
        listPath: '/orders',
        list: () =>
          import('./orders/partner-order-list.component').then((m) => m.PartnerOrderListComponent),
        form: () =>
          import('./orders/partner-order-detail.component').then(
            (m) => m.PartnerOrderDetailComponent,
          ),
        width: 820,
      }),
      {
        path: 'documents',
        loadComponent: () =>
          import('./documents/partner-document-list.component').then(
            (m) => m.PartnerDocumentListComponent,
          ),
        title: 'Chứng từ',
        canActivate: [permissionGuard],
        data: { permissions: [PARTNER_PERMISSIONS.documentRead] },
      },
      modalRoute({
        path: 'documents/new',
        title: 'Nộp chứng từ',
        perms: [PARTNER_PERMISSIONS.documentRead, PARTNER_PERMISSIONS.documentSubmit],
        listPath: '/documents',
        list: () =>
          import('./documents/partner-document-list.component').then(
            (m) => m.PartnerDocumentListComponent,
          ),
        form: () =>
          import('./documents/partner-document-upload.component').then(
            (m) => m.PartnerDocumentUploadComponent,
          ),
        width: 640,
      }),
      modalRoute({
        path: 'documents/:id/upload',
        title: 'Tiếp tục nộp chứng từ',
        perms: [PARTNER_PERMISSIONS.documentRead, PARTNER_PERMISSIONS.documentSubmit],
        listPath: '/documents',
        list: () =>
          import('./documents/partner-document-list.component').then(
            (m) => m.PartnerDocumentListComponent,
          ),
        form: () =>
          import('./documents/partner-document-upload.component').then(
            (m) => m.PartnerDocumentUploadComponent,
          ),
        width: 640,
      }),
      { path: '**', redirectTo: '' },
    ],
  },
  { path: '**', redirectTo: '' },
];
