export * from './contracts.service';
import { ContractsApi } from './contracts.service';
export * from './dashboards.service';
import { DashboardsApi } from './dashboards.service';
export * from './order-imports.service';
import { OrderImportsApi } from './order-imports.service';
export * from './orders.service';
import { OrdersApi } from './orders.service';
export const APIS = [ContractsApi, DashboardsApi, OrderImportsApi, OrdersApi];
