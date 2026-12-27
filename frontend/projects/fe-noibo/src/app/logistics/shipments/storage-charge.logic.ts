import { xnkT } from 'shared-ui';
import type {
  ContainerItem,
  ContainerMilestonesBody,
  FreeTimeBody,
  ShipmentItem,
  StorageChargeItem,
  StorageChargeKind,
  StorageChargeState,
} from '../logistics.models';
import type { LogisticsTone } from '../logistics-labels';
import { formatDate } from '../../trade/trade-labels';

/** Logic thuần của phí lưu container và lưu bãi. Con số chính thức do logistics-service tính. */

const DAY_MS = 86_400_000;
/** Còn từ 0 đến ngần này ngày miễn phí thì coi là sắp hết hạn (logistics-service.yaml, StorageCharge.state). */
const EXPIRING_DAYS = 3;

export function chargeKindLabel(kind: StorageChargeKind): string {
  return kind === 'DEMURRAGE' ? xnkT('Lưu bãi tại cảng (DEM)') : xnkT('Lưu container ngoài cảng (DET)');
}

export function chargeStateLabel(state: StorageChargeState): string {
  switch (state) {
    case 'NOT_STARTED':
      return xnkT('Chưa bắt đầu tính');
    case 'RUNNING':
      return xnkT('Trong hạn miễn phí');
    case 'EXPIRING':
      return xnkT('Sắp hết hạn miễn phí');
    case 'EXCEEDED':
      return xnkT('Đã quá hạn miễn phí');
    case 'STOPPED':
      return xnkT('Đã dừng tính');
  }
}

export function chargeStateTone(state: StorageChargeState): LogisticsTone {
  switch (state) {
    case 'RUNNING':
      return 'approved';
    case 'EXPIRING':
      return 'pending';
    case 'EXCEEDED':
      return 'rejected';
    default:
      return 'cancelled';
  }
}

/** Số ngày còn lại hoặc đã quá. Chưa bắt đầu hoặc đã dừng thì không còn đếm ngược. */
export function daysLeftText(charge: Pick<StorageChargeItem, 'state' | 'daysLeft'>): string {
  const days = charge.daysLeft;
  if (days === null || days === undefined || charge.state === 'NOT_STARTED' || charge.state === 'STOPPED') {
    return '—';
  }
  if (days === 0) {
    return xnkT('Hết hạn hôm nay');
  }
  return days > 0 ? xnkT('Còn {n} ngày', { n: days }) : xnkT('Quá {n} ngày', { n: -days });
}

/**
 * Lô đã giao hoặc đã đóng mà container chưa có ngày lấy khỏi cảng: backend trả phí lưu bãi đã dừng với 0 ngày
 * và không có số tiền. Đó là thiếu dữ liệu, không phải không phát sinh phí, nên phải nhắc nhập ngày.
 */
export function needsGateOutDate(
  charge: Pick<StorageChargeItem, 'kind' | 'state' | 'containerId'>,
  containers: readonly ContainerItem[] | undefined,
): boolean {
  if (charge.kind !== 'DEMURRAGE' || charge.state !== 'STOPPED') {
    return false;
  }
  const container = containers?.find((c) => c.id === charge.containerId);
  return container !== undefined && !container.gateOutDate;
}

export interface FreeTimeFormValue {
  demurrageFreeDays: string;
  detentionFreeDays: string;
  demurrageDailyRate: string;
  detentionDailyRate: string;
  currency: string;
}

export function toFreeTimeForm(freeTime: FreeTimeBody | null | undefined): FreeTimeFormValue {
  const text = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  return {
    demurrageFreeDays: text(freeTime?.demurrageFreeDays),
    detentionFreeDays: text(freeTime?.detentionFreeDays),
    demurrageDailyRate: text(freeTime?.demurrageDailyRate),
    detentionDailyRate: text(freeTime?.detentionDailyRate),
    currency: text(freeTime?.currency),
  };
}

export type FreeTimeFormError = 'DAYS' | 'RATE' | 'CURRENCY';

function parseDays(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') {
    return null;
  }
  return /^\d{1,2}$/.test(t) && Number(t) <= 90 ? Number(t) : undefined;
}

/** Giữ nguyên chuỗi thập phân, không đổi sang số thực. */
function parseRate(text: string): string | null | undefined {
  const t = text.trim();
  if (t === '') {
    return null;
  }
  return /^\d{1,15}(\.\d{1,4})?$/.test(t) ? t : undefined;
}

/** Form → thân yêu cầu. Ô trống gửi null để xóa giá trị cũ. */
export function toFreeTimeBody(v: FreeTimeFormValue): { body: FreeTimeBody } | { error: FreeTimeFormError } {
  const demurrageFreeDays = parseDays(v.demurrageFreeDays);
  const detentionFreeDays = parseDays(v.detentionFreeDays);
  if (demurrageFreeDays === undefined || detentionFreeDays === undefined) {
    return { error: 'DAYS' };
  }
  const demurrageDailyRate = parseRate(v.demurrageDailyRate);
  const detentionDailyRate = parseRate(v.detentionDailyRate);
  if (demurrageDailyRate === undefined || detentionDailyRate === undefined) {
    return { error: 'RATE' };
  }
  const currency = v.currency.trim() || null;
  const hasRate = demurrageDailyRate !== null || detentionDailyRate !== null;
  if ((hasRate && currency === null) || (currency !== null && !/^[A-Z]{3}$/.test(currency))) {
    return { error: 'CURRENCY' };
  }
  return { body: { demurrageFreeDays, detentionFreeDays, demurrageDailyRate, detentionDailyRate, currency } };
}

export function freeTimeErrorText(error: FreeTimeFormError): string {
  switch (error) {
    case 'DAYS':
      return xnkT('Số ngày miễn phí là số nguyên từ 0 đến 90.');
    case 'RATE':
      return xnkT('Đơn giá phải là số không âm, tối đa 4 chữ số thập phân.');
    case 'CURRENCY':
      return xnkT('Chọn đồng tiền khi có đơn giá.');
  }
}

/** Ngày dạng yyyy-MM-dd nên so sánh chuỗi là đúng thứ tự thời gian. Ô trống thành null. */
export function toMilestonesBody(gateOutDate: string, emptyReturnedDate: string): ContainerMilestonesBody {
  return { gateOutDate: gateOutDate || null, emptyReturnedDate: emptyReturnedDate || null };
}

export function milestonesReversed(body: ContainerMilestonesBody): boolean {
  return body.gateOutDate !== null && body.emptyReturnedDate !== null && body.emptyReturnedDate < body.gateOutDate;
}

/**
 * Container đã có ngày lấy hoặc trả vỏ nhưng số container không còn trong danh sách sắp lưu.
 * Backend giữ các ngày theo số container, nên xóa hoặc đổi số là mất chúng.
 */
export function containersLosingMilestones(
  before: readonly ContainerItem[],
  after: readonly ContainerItem[],
): string[] {
  const kept = new Set(after.map((c) => c.containerNo.trim().toUpperCase()));
  return before
    .filter((c) => (c.gateOutDate || c.emptyReturnedDate) && !kept.has(c.containerNo.trim().toUpperCase()))
    .map((c) => c.containerNo);
}

/** Ngày yyyy-MM-dd theo giờ Việt Nam của một thời điểm. */
export function vietnamDay(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/**
 * Thời điểm (etd, eta, atd, ata) → dd/MM/yyyy theo ngày Việt Nam, cùng cách backend tính ngày nghiệp vụ.
 * Chuỗi chỉ có ngày thì giữ nguyên ngày, không đổi múi giờ.
 */
export function instantDateText(value: string | null | undefined): string {
  if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return formatDate(value);
  }
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? value : formatDate(vietnamDay(instant));
}

function dayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) / DAY_MS;
}

/** Nhân đơn giá với số ngày bằng số nguyên lớn (4 chữ số lẻ), không qua số thực. */
function multiplyRate(rate: string, days: number): string {
  const [int = '0', dec = ''] = rate.split('.');
  const scaled = BigInt(int + dec.padEnd(4, '0').slice(0, 4)) * BigInt(days);
  const digits = scaled.toString().padStart(5, '0');
  return `${digits.slice(0, -4)}.${digits.slice(-4)}`;
}

/** Chỉ dùng cho dữ liệu mẫu: phí của từng container theo quy tắc F2 của đặc tả. */
export function chargesOfShipment(s: ShipmentItem, today: string): StorageChargeItem[] {
  if (s.mode !== 'SEA') {
    return [];
  }
  const ft = s.freeTime;
  const arrived = s.ata ? vietnamDay(new Date(s.ata)) : null;
  const one = (
    c: ContainerItem,
    kind: StorageChargeKind,
    start: string | null,
    stop: string | null,
    freeDays: number | null | undefined,
    rate: string | null | undefined,
  ): StorageChargeItem => {
    const base = { shipmentId: s.id, shipmentNo: s.no, containerId: c.id ?? '', containerNo: c.containerNo, kind };
    if (!start || freeDays === null || freeDays === undefined) {
      return { ...base, state: 'NOT_STARTED', lastFreeDate: null, daysLeft: null, chargeableDays: 0, estimatedAmount: null, currency: ft?.currency ?? null };
    }
    const lastFree = dayNumber(start) + freeDays - 1;
    if (kind === 'DEMURRAGE' && !stop && (s.status === 'DELIVERED' || s.status === 'CLOSED')) {
      const lastFreeDate = new Date(lastFree * DAY_MS).toISOString().slice(0, 10);
      return { ...base, state: 'STOPPED', lastFreeDate, daysLeft: null, chargeableDays: 0, estimatedAmount: null, currency: ft?.currency ?? null };
    }
    const daysLeft = lastFree - dayNumber(stop ?? today);
    const chargeableDays = Math.max(0, -daysLeft);
    const state: StorageChargeState = stop
      ? 'STOPPED'
      : daysLeft < 0
        ? 'EXCEEDED'
        : daysLeft <= EXPIRING_DAYS
          ? 'EXPIRING'
          : 'RUNNING';
    return {
      ...base,
      state,
      lastFreeDate: new Date(lastFree * DAY_MS).toISOString().slice(0, 10),
      daysLeft: stop ? null : daysLeft,
      chargeableDays,
      estimatedAmount: rate ? multiplyRate(rate, chargeableDays) : null,
      currency: ft?.currency ?? null,
    };
  };
  return (s.containers ?? []).flatMap((c) => [
    one(c, 'DEMURRAGE', arrived, c.gateOutDate ?? null, ft?.demurrageFreeDays, ft?.demurrageDailyRate),
    one(c, 'DETENTION', c.gateOutDate ?? null, c.emptyReturnedDate ?? null, ft?.detentionFreeDays, ft?.detentionDailyRate),
  ]);
}
