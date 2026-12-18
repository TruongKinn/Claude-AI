import { Routes } from '@angular/router';
import { permissionGuard } from 'shared-ui';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { provideLogistics } from '../provide-logistics';
import { DocumentDetailComponent } from './document-detail.component';
import { DocumentFormComponent } from './document-form.component';
import { DocumentListComponent } from './document-list.component';

/**
 * Khu vực chứng từ: tải lười cả mã màn hình và cổng dữ liệu (không đưa vào bundle ban đầu).
 * Cổng dữ liệu nằm ở route cha để mọi màn hình con dùng chung một thể hiện trong phạm vi khu vực.
 */
export const DOCUMENT_ROUTES: Routes = [
  {
    path: '',
    providers: provideLogistics(resolveMasterDataSource(document)),
    children: [
      {
        path: '',
        component: DocumentListComponent,
        title: 'Chứng từ',
        canActivate: [permissionGuard],
        data: { permissions: ['document:read'] },
      },
      {
        path: 'moi',
        component: DocumentFormComponent,
        title: 'Lập chứng từ',
        canActivate: [permissionGuard],
        data: { permissions: ['document:create'] },
      },
      {
        path: ':id/sua',
        component: DocumentFormComponent,
        title: 'Sửa chứng từ',
        canActivate: [permissionGuard],
        data: { permissions: ['document:update'] },
      },
      {
        path: ':id',
        component: DocumentDetailComponent,
        title: 'Chi tiết chứng từ',
        canActivate: [permissionGuard],
        data: { permissions: ['document:read'] },
      },
    ],
  },
];
