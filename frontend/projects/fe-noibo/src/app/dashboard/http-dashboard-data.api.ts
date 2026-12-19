import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { FinanceService, LogisticsService, TradeService } from 'api-client';
import type { DashboardDataApi, DocumentsByStatusData, OrdersByStatusData, ReceivablesDueData, ShipmentsInFlightData } from './dashboard-data.api';

/** Cài đặt thật: gọi client sinh từ contracts/openapi (nhóm dashboards của trade, finance, logistics). */
@Injectable()
export class HttpDashboardDataApi implements DashboardDataApi {
  private readonly trade = inject(TradeService.DashboardsApi);
  private readonly finance = inject(FinanceService.DashboardsApi);
  private readonly logistics = inject(LogisticsService.DashboardsApi);

  ordersByStatus(): Observable<OrdersByStatusData> {
    return this.trade.getOrdersByStatus().pipe(
      map((r) => ({
        total: r.total,
        items: r.items.map((i) => ({ status: i.status, count: i.count })),
        contracts: r.contracts.map((i) => ({ status: i.status, count: i.count })),
      })),
    );
  }

  receivablesDue(): Observable<ReceivablesDueData> {
    return this.finance.getReceivablesDue().pipe(
      map((r) => ({
        asOf: r.asOf,
        withoutDueDate: r.withoutDueDate,
        items: r.items.map((i) => ({
          kind: i.kind,
          bucket: i.bucket,
          currency: i.currency,
          count: i.count,
          outstandingAmount: i.outstandingAmount,
        })),
      })),
    );
  }

  shipmentsInFlight(): Observable<ShipmentsInFlightData> {
    return this.logistics.getShipmentsInFlight().pipe(
      map((r) => ({ total: r.total, items: r.items.map((i) => ({ status: i.status, count: i.count })) })),
    );
  }
  documentsByStatus(): Observable<DocumentsByStatusData> {
    return this.logistics.getDocumentsByStatus().pipe(
      map((r) => ({ total: r.total, items: r.items.map((i) => ({ status: i.status, count: i.count })) })),
    );
  }
}
