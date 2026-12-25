import { Routes } from '@angular/router';
import { modalRoute } from '../../shared/form-modal.component';
import { permissionGuard } from 'shared-ui';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideLogistics } from '../provide-logistics';
import { ShipmentDetailComponent } from './shipment-detail.component';
import { ShipmentFormComponent } from './shipment-form.component';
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
      modalRoute({ path: 'new', title: 'Tạo lô hàng', perms: ['shipment:manage'], listPath: '/shipments', list: async () => ShipmentListComponent, form: async () => ShipmentFormComponent, width: 860 }),
      modalRoute({ path: ':id', title: 'Chi tiết lô hàng', perms: ['shipment:read'], listPath: '/shipments', list: async () => ShipmentListComponent, form: async () => ShipmentDetailComponent, width: 1000, detail: true }),
    ],
  },
];
