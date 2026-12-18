import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideFinance } from '../provide-finance';
import { RateCsvImportComponent } from './rate-csv-import.component';
import { RateFormComponent } from './rate-form.component';
import { RateListComponent } from './rate-list.component';

/**
 * Khu vực tỷ giá: tải lười cả mã màn hình và cổng dữ liệu (không đưa vào bundle ban đầu).
 * Cổng dữ liệu nằm ở route cha để mọi màn hình con dùng chung một thể hiện trong phạm vi khu vực.
 */
export const RATE_ROUTES: Routes = [
  {
    path: '',
    providers: provideFinance(resolveMasterDataSource(document)),
    children: [
      {
        path: '',
        component: RateListComponent,
        title: 'Tỷ giá',
        canActivate: [permissionGuard],
        data: { permissions: ['finance:view'] },
      },
      {
        path: 'moi',
        component: RateFormComponent,
        title: 'Nhập tỷ giá',
        canActivate: [permissionGuard],
        data: { permissions: ['rate:manage'] },
      },
      {
        path: 'nhap-csv',
        component: RateCsvImportComponent,
        title: 'Nhập tỷ giá từ CSV',
        canActivate: [permissionGuard],
        data: { permissions: ['rate:manage'] },
      },
    ],
  },
];
