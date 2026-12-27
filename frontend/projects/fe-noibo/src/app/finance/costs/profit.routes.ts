import { Routes } from '@angular/router';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideFinance } from '../provide-finance';
import { OrderProfitListComponent } from './order-profit-list.component';

/** Lãi/lỗ đơn xuất: tải lười cả mã màn hình và cổng dữ liệu. Quyền đã khai báo ở route cha (app.routes.ts). */
export const PROFIT_ROUTES: Routes = [
  {
    path: '',
    providers: provideFinance(resolveMasterDataSource(document)),
    component: OrderProfitListComponent,
    title: 'Lãi/lỗ đơn xuất',
  },
];
