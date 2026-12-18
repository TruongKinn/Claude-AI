import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideFinance } from '../provide-finance';
import { AccountItemDetailComponent } from './account-item-detail.component';
import { AccountItemListComponent } from './account-item-list.component';
import { PaymentFormComponent } from './payment-form.component';
import { ReconciliationUploadComponent } from './reconciliation-upload.component';

/**
 * Khu vực công nợ: tải lười cả mã màn hình và cổng dữ liệu (không đưa vào bundle ban đầu).
 * Cổng dữ liệu nằm ở route cha để mọi màn hình con dùng chung một thể hiện trong phạm vi khu vực.
 */
export const LEDGER_ROUTES: Routes = [
  {
    path: '',
    providers: provideFinance(resolveMasterDataSource(document)),
    children: [
      {
        path: '',
        component: AccountItemListComponent,
        title: 'Công nợ',
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'thanh-toan',
        component: PaymentFormComponent,
        title: 'Ghi thanh toán',
        canActivate: [permissionGuard],
        data: { permissions: ['payment:record'] },
      },
      {
        path: 'doi-soat',
        component: ReconciliationUploadComponent,
        title: 'Đối soát',
        canActivate: [permissionGuard],
        data: { permissions: ['payment:record'] },
      },
      {
        path: ':id',
        component: AccountItemDetailComponent,
        title: 'Chi tiết công nợ',
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
    ],
  },
];
