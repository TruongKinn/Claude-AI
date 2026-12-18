import { Routes } from '@angular/router';
import {
  PreviewDashboardComponent,
  PreviewDocumentDetailComponent,
  PreviewDocumentsComponent,
} from './preview/preview-pages';

// Tuyến hiện tại chỉ là bản xem trước giao diện. Các màn hình thật sẽ thay ở các phase sau.
export const routes: Routes = [
  { path: '', component: PreviewDashboardComponent, title: 'Tổng quan' },
  { path: 'chung-tu', component: PreviewDocumentsComponent, title: 'Chứng từ' },
  { path: 'chung-tu/:code', component: PreviewDocumentDetailComponent, title: 'Chi tiết chứng từ' },
  { path: '**', redirectTo: '' },
];
