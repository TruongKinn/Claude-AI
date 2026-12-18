import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideFinance } from '../provide-finance';
import { TaxRateAdminComponent } from './tax-rate-admin.component';

/**
 * Khu vực biểu thuế: tải lười cả mã màn hình và cổng dữ liệu (không đưa vào bundle ban đầu).
 * Cổng dữ liệu nằm ở route cha để mọi màn hình con dùng chung một thể hiện trong phạm vi khu vực.
 */
export const TAX_ROUTES: Routes = [
  {
    path: '',
    providers: provideFinance(resolveMasterDataSource(document)),
    children: [
      {
        path: '',
        component: TaxRateAdminComponent,
        title: 'Mã HS và biểu thuế',
        canActivate: [permissionGuard],
        data: { permissions: ['tax:read'] },
      },
    ],
  },
];
