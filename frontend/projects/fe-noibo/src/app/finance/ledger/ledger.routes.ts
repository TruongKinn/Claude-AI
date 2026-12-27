import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { modalRoute } from '../../shared/form-modal.component';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideFinance } from '../provide-finance';
import { AccountAgingComponent } from './account-aging.component';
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
      // Đặt trước ':id' để "aging" không bị coi là mã công nợ.
      {
        path: 'aging',
        component: AccountAgingComponent,
        title: 'Tuổi nợ',
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      modalRoute({ path: 'payments', title: 'Ghi thanh toán', perms: ['payment:record'], listPath: '/ledger', list: async () => AccountItemListComponent, form: async () => PaymentFormComponent, width: 900 }),
      modalRoute({ path: 'reconciliation', title: 'Đối soát', perms: ['payment:record'], listPath: '/ledger', list: async () => AccountItemListComponent, form: async () => ReconciliationUploadComponent, width: 760 }),
      modalRoute({ path: ':id', title: 'Chi tiết công nợ', perms: ['finance:view'], listPath: '/ledger', list: async () => AccountItemListComponent, form: async () => AccountItemDetailComponent, width: 1000, detail: true }),
    ],
  },
];
