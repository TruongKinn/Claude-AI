import { Injectable } from '@angular/core';
import { of } from 'rxjs';
import type { Observable } from 'rxjs';
import type { DashboardDataApi, DocumentsByStatusData, OrdersByStatusData, ReceivablesDueData, ShipmentsInFlightData } from './dashboard-data.api';

/** Dữ liệu mẫu cho chế độ fixture (không có backend). */
@Injectable()
export class FixtureDashboardDataApi implements DashboardDataApi {
  ordersByStatus(): Observable<OrdersByStatusData> {
    return of({
      total: 29,
      items: [
        { status: 'DRAFT', count: 4 },
        { status: 'SUBMITTED', count: 3 },
        { status: 'APPROVED', count: 9 },
        { status: 'REJECTED', count: 1 },
        { status: 'IN_FULFILLMENT', count: 7 },
        { status: 'COMPLETED', count: 5 },
        { status: 'CANCELLED', count: 0 },
      ],
      contracts: [
        { status: 'DRAFT', count: 2 },
        { status: 'PENDING_APPROVAL', count: 2 },
        { status: 'APPROVED', count: 8 },
        { status: 'REJECTED', count: 0 },
        { status: 'CANCELLED', count: 1 },
        { status: 'CLOSED', count: 3 },
      ],
    });
  }

  receivablesDue(): Observable<ReceivablesDueData> {
    return of({
      asOf: '2026-12-19',
      withoutDueDate: 0,
      items: [
        { kind: 'AR', bucket: 'OVERDUE', currency: 'VND', count: 2, outstandingAmount: '184000000.0000' },
        { kind: 'AR', bucket: 'DUE_7D', currency: 'VND', count: 3, outstandingAmount: '96500000.0000' },
        { kind: 'AR', bucket: 'DUE_30D', currency: 'VND', count: 5, outstandingAmount: '310000000.0000' },
        { kind: 'AR', bucket: 'OVERDUE', currency: 'USD', count: 1, outstandingAmount: '12500.0000' },
        { kind: 'AR', bucket: 'DUE_30D', currency: 'USD', count: 2, outstandingAmount: '48200.0000' },
        { kind: 'AP', bucket: 'DUE_7D', currency: 'USD', count: 2, outstandingAmount: '21000.0000' },
      ],
    });
  }

  shipmentsInFlight(): Observable<ShipmentsInFlightData> {
    return of({
      total: 11,
      items: [
        { status: 'PLANNED', count: 2 },
        { status: 'BOOKED', count: 3 },
        { status: 'IN_TRANSIT', count: 4 },
        { status: 'ARRIVED', count: 1 },
        { status: 'CUSTOMS_CLEARANCE', count: 1 },
      ],
    });
  }

  documentsByStatus(): Observable<DocumentsByStatusData> {
    return of({
      total: 14,
      items: [
        { status: 'DRAFT', count: 3 },
        { status: 'SUBMITTED', count: 4 },
        { status: 'APPROVED', count: 6 },
        { status: 'REJECTED', count: 1 },
        { status: 'SUPERSEDED', count: 0 },
      ],
    });
  }
}
