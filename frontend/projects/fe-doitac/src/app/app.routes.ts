import { Routes } from '@angular/router';
import { PortalDocumentDetailComponent, PortalDocumentsComponent, PortalOverviewComponent } from './portal-pages';

// Partner portal routes. Screens are preview-only until the API and login flow are connected.
export const routes: Routes = [
  { path: '', component: PortalOverviewComponent, title: 'Overview' },
  { path: 'documents', component: PortalDocumentsComponent, title: 'Documents' },
  { path: 'documents/:code', component: PortalDocumentDetailComponent, title: 'Document details' },
  { path: '**', redirectTo: '' },
];
