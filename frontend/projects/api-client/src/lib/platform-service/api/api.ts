export * from './audit.service';
import { AuditApi } from './audit.service';
export * from './notifications.service';
import { NotificationsApi } from './notifications.service';
export * from './reports.service';
import { ReportsApi } from './reports.service';
export * from './search.service';
import { SearchApi } from './search.service';
export const APIS = [AuditApi, NotificationsApi, ReportsApi, SearchApi];
