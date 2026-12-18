import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { PARTNER_PERMISSIONS } from './access/partner-access';
import { partnerAuthGuard } from './auth/partner-auth.guard';
import { PartnerForbiddenComponent } from './auth/partner-forbidden.component';
import { PartnerLoginCallbackComponent } from './auth/partner-login-callback.component';
import { PartnerLayoutComponent } from './layout/partner-layout.component';

/**
 * Cổng đối tác (realm xnk-partner). Mọi màn hình, trừ callback và forbidden, nằm trong khung đối tác và cần đăng nhập.
 * Màn hình khai báo quyền trong data.permissions; permissionGuard chỉ là lớp giao diện, backend trả 403 khi thiếu quyền.
 * Các màn hình tải lười để giữ bundle ban đầu nhỏ.
 */
export const routes: Routes = [
  { path: 'callback', component: PartnerLoginCallbackComponent, title: 'Signing in' },
  { path: 'forbidden', component: PartnerForbiddenComponent, title: 'No access' },
  {
    path: '',
    component: PartnerLayoutComponent,
    canActivate: [partnerAuthGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/overview.component').then((m) => m.OverviewComponent),
        title: 'Overview',
      },
      {
        path: 'orders',
        loadComponent: () => import('./orders/partner-order-list.component').then((m) => m.PartnerOrderListComponent),
        title: 'Orders',
        canActivate: [permissionGuard],
        data: { permissions: [PARTNER_PERMISSIONS.orderRead] },
      },
      {
        path: 'orders/:id',
        loadComponent: () => import('./orders/partner-order-detail.component').then((m) => m.PartnerOrderDetailComponent),
        title: 'Order details',
        canActivate: [permissionGuard],
        data: { permissions: [PARTNER_PERMISSIONS.orderRead] },
      },
      {
        path: 'documents',
        loadComponent: () =>
          import('./documents/partner-document-list.component').then((m) => m.PartnerDocumentListComponent),
        title: 'Documents',
        canActivate: [permissionGuard],
        data: { permissions: [PARTNER_PERMISSIONS.documentRead] },
      },
      { path: '**', redirectTo: '' },
    ],
  },
  { path: '**', redirectTo: '' },
];
