import { Routes } from '@angular/router';
import { DocumentsPageComponent } from './pages/documents.page';
import { OverviewPageComponent } from './pages/overview.page';
import { PlaceholderPageComponent } from './pages/placeholder.page';
import { ShipmentDetailPageComponent } from './pages/shipment-detail.page';
import { ShipmentsPageComponent } from './pages/shipments.page';

export const routes: Routes = [
  { path: '', component: OverviewPageComponent, title: 'Tổng quan' },
  { path: 'chung-tu', component: DocumentsPageComponent, title: 'Chứng từ' },
  { path: 'lo-hang', component: ShipmentsPageComponent, title: 'Lô hàng' },
  { path: 'lo-hang/:code', component: ShipmentDetailPageComponent, title: 'Chi tiết lô hàng' },
  { path: 'hop-dong', component: PlaceholderPageComponent, title: 'Hợp đồng', data: { label: 'Hợp đồng' } },
  { path: 'cong-no', component: PlaceholderPageComponent, title: 'Công nợ', data: { label: 'Công nợ' } },
  { path: 'bao-cao', component: PlaceholderPageComponent, title: 'Báo cáo', data: { label: 'Báo cáo' } },
  { path: 'doi-tac', component: PlaceholderPageComponent, title: 'Đối tác', data: { label: 'Đối tác' } },
  { path: 'san-pham', component: PlaceholderPageComponent, title: 'Sản phẩm', data: { label: 'Sản phẩm' } },
  { path: 'ma-hs', component: PlaceholderPageComponent, title: 'Mã HS và biểu thuế', data: { label: 'Mã HS và biểu thuế' } },
  { path: 'ty-gia', component: PlaceholderPageComponent, title: 'Tỷ giá', data: { label: 'Tỷ giá' } },
  { path: '**', redirectTo: '' },
];
