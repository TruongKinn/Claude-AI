import { TradeService, LogisticsService } from 'api-client';
import type { StatusTone } from 'shared-ui';

/** Nhãn trạng thái đơn hàng cho đối tác (tiếng Anh mặc định, có bản tiếng Việt qua i18n). */
export function orderStatusLabel(status: TradeService.OrderStatus): string {
  switch (status) {
    case TradeService.OrderStatus.Draft:
      return $localize`Draft`;
    case TradeService.OrderStatus.Submitted:
      return $localize`Awaiting approval`;
    case TradeService.OrderStatus.Approved:
      return $localize`Approved`;
    case TradeService.OrderStatus.Rejected:
      return $localize`Rejected`;
    case TradeService.OrderStatus.InFulfillment:
      return $localize`In fulfilment`;
    case TradeService.OrderStatus.Completed:
      return $localize`Completed`;
    case TradeService.OrderStatus.Cancelled:
      return $localize`Cancelled`;
    default:
      return String(status);
  }
}

export function orderStatusTone(status: TradeService.OrderStatus): StatusTone {
  switch (status) {
    case TradeService.OrderStatus.Draft:
    case TradeService.OrderStatus.Submitted:
      return 'pending';
    case TradeService.OrderStatus.Rejected:
      return 'rejected';
    case TradeService.OrderStatus.Cancelled:
      return 'cancelled';
    default:
      return 'approved';
  }
}

export function documentStatusLabel(status: LogisticsService.DocumentStatus): string {
  switch (status) {
    case LogisticsService.DocumentStatus.Draft:
      return $localize`Draft`;
    case LogisticsService.DocumentStatus.Submitted:
      return $localize`Awaiting approval`;
    case LogisticsService.DocumentStatus.Approved:
      return $localize`Approved`;
    case LogisticsService.DocumentStatus.Rejected:
      return $localize`Rejected`;
    case LogisticsService.DocumentStatus.Superseded:
      return $localize`Replaced by newer version`;
    default:
      return String(status);
  }
}

export function documentStatusTone(status: LogisticsService.DocumentStatus): StatusTone {
  switch (status) {
    case LogisticsService.DocumentStatus.Draft:
    case LogisticsService.DocumentStatus.Submitted:
      return 'pending';
    case LogisticsService.DocumentStatus.Rejected:
      return 'rejected';
    case LogisticsService.DocumentStatus.Superseded:
      return 'cancelled';
    default:
      return 'approved';
  }
}

export function scanStatusLabel(scanStatus: string): string {
  switch (scanStatus) {
    case 'CLEAN':
      return $localize`Ready`;
    case 'PENDING':
      return $localize`Checking file`;
    default:
      return $localize`Not available`;
  }
}
