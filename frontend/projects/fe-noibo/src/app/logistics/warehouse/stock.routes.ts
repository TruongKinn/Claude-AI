import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { modalRoute } from '../../shared/form-modal.component';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideLogistics } from '../provide-logistics';
import { StockListComponent } from './stock-list.component';
import { StockMovementFormComponent } from './stock-movement-form.component';

/**
 * Khu vực tồn kho: tải lười cả mã màn hình và cổng dữ liệu (không đưa vào bundle ban đầu).
 * Cổng dữ liệu nằm ở route cha để mọi màn hình con dùng chung một thể hiện trong phạm vi khu vực.
 */
export const STOCK_ROUTES: Routes = [
  {
    path: '',
    providers: provideLogistics(resolveMasterDataSource(document)),
    children: [
      {
        path: '',
        component: StockListComponent,
        title: 'Tồn kho',
        canActivate: [permissionGuard],
        data: { permissions: ['stock:read'] },
      },
      modalRoute({ path: 'stock-movements', title: 'Nhập, xuất kho', perms: ['stock:move'], listPath: '/inventory', list: async () => StockListComponent, form: async () => StockMovementFormComponent, width: 860 }),
    ],
  },
];
