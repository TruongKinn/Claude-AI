import { Routes } from '@angular/router';
import { DocumentDetailComponent } from './pages/document-detail.component';
import { DocumentsListComponent } from './pages/documents-list.component';
import { OverviewComponent } from './pages/overview.component';
import { ShipmentsComponent } from './pages/shipments.component';
import { StatementsComponent } from './pages/statements.component';

// Partner portal routes. Screens use dummy data until the partner API and login flow are connected.
export const routes: Routes = [
  { path: '', component: OverviewComponent, title: 'Overview' },
  { path: 'documents', component: DocumentsListComponent, title: 'Documents' },
  { path: 'documents/:code', component: DocumentDetailComponent, title: 'Document details' },
  { path: 'shipments', component: ShipmentsComponent, title: 'Shipments' },
  { path: 'statements', component: StatementsComponent, title: 'Statements' },
  { path: '**', redirectTo: '' },
];
