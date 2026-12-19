import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type { DocumentStatus, ShipmentStatus } from '../logistics/logistics.models';
import type { ContractStatus, OrderStatus } from '../trade/models';
import type { DueItem, StatusCount } from './dashboard-charts.logic';

/** Đơn hàng và hợp đồng theo trạng thái (GET /api/trade/v1/dashboards/orders-by-status). */
export interface OrdersByStatusData {
  total: number;
  items: StatusCount<OrderStatus>[];
  /** Rỗng khi người dùng không có contract:read. */
  contracts: StatusCount<ContractStatus>[];
}

/** Công nợ đến hạn (GET /api/finance/v1/dashboards/receivables-due). */
export interface ReceivablesDueData {
  asOf: string;
  withoutDueDate: number;
  items: DueItem[];
}

/** Lô hàng đang đi (GET /api/logistics/v1/dashboards/shipments-in-flight). */
export interface ShipmentsInFlightData {
  total: number;
  items: StatusCount<ShipmentStatus>[];
}

/** Chứng từ theo trạng thái (GET /api/logistics/v1/dashboards/documents-by-status). */
export interface DocumentsByStatusData {
  total: number;
  items: StatusCount<DocumentStatus>[];
}

/**
 * Cổng dữ liệu số liệu tổng hợp của bảng điều khiển. Mỗi service sở hữu dữ liệu trả số liệu đã thu hẹp theo phạm vi
 * của người gọi. Hai cài đặt: HttpDashboardDataApi (client sinh từ OpenAPI) và FixtureDashboardDataApi.
 */
export interface DashboardDataApi {
  ordersByStatus(): Observable<OrdersByStatusData>;
  receivablesDue(): Observable<ReceivablesDueData>;
  shipmentsInFlight(): Observable<ShipmentsInFlightData>;
  documentsByStatus(): Observable<DocumentsByStatusData>;
}

export const DASHBOARD_DATA_API = new InjectionToken<DashboardDataApi>('DASHBOARD_DATA_API');
