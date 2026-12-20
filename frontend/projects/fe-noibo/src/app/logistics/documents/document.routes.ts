import { Routes } from '@angular/router';
import { modalRoute } from '../../shared/form-modal.component';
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
      modalRoute({ path: 'new', title: 'Lập chứng từ', perms: ['document:create'], listPath: '/documents', list: async () => DocumentListComponent, form: async () => DocumentFormComponent, width: 860 }),
      modalRoute({ path: ':id/edit', title: 'Sửa chứng từ', perms: ['document:update'], listPath: '/documents', list: async () => DocumentListComponent, form: async () => DocumentFormComponent, width: 860 }),
      modalRoute({ path: ':id', title: 'Chi tiết chứng từ', perms: ['document:read'], listPath: '/documents', list: async () => DocumentListComponent, form: async () => DocumentDetailComponent, width: 1000, detail: true }),
    ],
  },
];
