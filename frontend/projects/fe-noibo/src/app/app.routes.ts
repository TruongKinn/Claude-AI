import { Routes } from '@angular/router';
import {
  PreviewDashboardComponent,
  PreviewDocumentDetailComponent,
  PreviewDocumentsComponent,
} from './preview/preview-pages';
import { PreviewPlaceholderComponent, PreviewShipmentComponent } from './preview/shipment-overview';

// Tuyến hiện tại chỉ là bản xem trước giao diện. Các màn hình thật sẽ thay ở các phase sau.
// Mục điều hướng chưa có màn hình thì hiện trang "đang xây dựng" thay vì quay về trang chủ.
export const routes: Routes = [
  { path: '', component: PreviewDashboardComponent, title: 'Tổng quan' },
  { path: 'chung-tu', component: PreviewDocumentsComponent, title: 'Chứng từ' },
  { path: 'chung-tu/:code', component: PreviewDocumentDetailComponent, title: 'Chi tiết chứng từ' },
  { path: 'lo-hang', redirectTo: 'lo-hang/LH-2026-0412', pathMatch: 'full' },
  { path: 'lo-hang/:code', component: PreviewShipmentComponent, title: 'Lô hàng' },
  { path: 'lo-hang/:code/:tab', component: PreviewShipmentComponent, title: 'Lô hàng' },
  { path: '**', component: PreviewPlaceholderComponent, title: 'Đang xây dựng' },
];
