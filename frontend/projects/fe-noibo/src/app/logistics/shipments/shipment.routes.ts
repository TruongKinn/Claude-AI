import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideLogistics } from '../provide-logistics';
import { ShipmentDetailComponent } from './shipment-detail.component';
import { ShipmentListComponent } from './shipment-list.component';

/**
 * Khu vực lô hàng: tải lười cả mã màn hình và cổng dữ liệu (không đưa vào bundle ban đầu).
 * Cổng dữ liệu nằm ở route cha để mọi màn hình con dùng chung một thể hiện trong phạm vi khu vực.
 */
export const SHIPMENT_ROUTES: Routes = [
  {
    path: '',
    providers: provideLogistics(resolveMasterDataSource(document)),
    children: [
      {
        path: '',
        component: ShipmentListComponent,
        title: 'Lô hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['shipment:read'] },
      },
      {
        path: ':id',
        component: ShipmentDetailComponent,
        title: 'Chi tiết lô hàng',
        canActivate: [permissionGuard],
        data: { permissions: ['shipment:read'] },
      },
    ],
  },
];
