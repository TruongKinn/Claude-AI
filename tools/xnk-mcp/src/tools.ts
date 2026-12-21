import * as z from 'zod/v4';
import type { XnkConfig, XnkService } from './config.js';
import { apiGet, XnkApiError, XnkUnreachableError, type FetchLike } from './client.js';

/** Giới hạn số bản ghi trả về cho tool danh sách, khớp với trợ lý AI của hệ thống. */
export const MAX_LIMIT = 20;

const uuid = z.uuid();
const isoDate = z.iso.date();
const currency = z.string().regex(/^[A-Z]{3}$/, 'Mã tiền tệ gồm 3 chữ in hoa, ví dụ USD');

const listLimit = z
    .number()
    .int()
    .min(1)
    .max(MAX_LIMIT)
    .optional()
    .describe(`Số bản ghi tối đa (mặc định và tối đa ${MAX_LIMIT})`);

export interface ToolRequest {
    service: XnkService;
    path: string;
    query: Record<string, string | number | undefined>;
}

export interface ToolDef {
    name: string;
    description: string;
    /** Schema zod: dùng cho cả validation lẫn JSON Schema gửi cho client. */
    inputSchema: z.ZodObject<z.ZodRawShape>;
    /** Chuyển tham số đã kiểm tra thành request GET. */
    build: (args: Record<string, any>) => ToolRequest;
    /** Tool danh sách: áp giới hạn số bản ghi. */
    paged?: boolean;
}

const contractStatus = z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'CLOSED']);
const orderStatus = z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'IN_FULFILLMENT', 'COMPLETED', 'CANCELLED']);
const shipmentStatus = z.enum([
    'PLANNED',
    'BOOKED',
    'IN_TRANSIT',
    'ARRIVED',
    'CUSTOMS_CLEARANCE',
    'DELIVERED',
    'CLOSED',
    'CANCELLED',
]);
const direction = z.enum(['IMPORT', 'EXPORT']).describe('Chiều: IMPORT (nhập) hoặc EXPORT (xuất)');

/** Chỉ đọc. Mỗi tool bám đúng một endpoint GET đã có trong backend. */
export const TOOLS: ToolDef[] = [
    {
        name: 'search_contracts',
        description: 'Tìm hợp đồng (lọc theo trạng thái, đối tác, chiều, tiền tệ, ngày ký). Tối đa 20 bản ghi.',
        inputSchema: z.object({
            status: contractStatus.optional(),
            partnerId: uuid.optional().describe('Mã đối tác (UUID)'),
            direction: direction.optional(),
            currency: currency.optional(),
            signedDateFrom: isoDate.optional().describe('Ngày ký từ (yyyy-MM-dd)'),
            signedDateTo: isoDate.optional().describe('Ngày ký đến (yyyy-MM-dd)'),
            limit: listLimit,
        }),
        build: (a) => ({ service: 'trade', path: '/api/trade/v1/contracts', query: pick(a, ['status', 'partnerId', 'direction', 'currency', 'signedDateFrom', 'signedDateTo', 'limit']) }),
        paged: true,
    },
    {
        name: 'get_contract',
        description: 'Xem chi tiết một hợp đồng theo id (UUID).',
        inputSchema: z.object({ id: uuid.describe('Mã hợp đồng (UUID)') }),
        build: (a) => ({ service: 'trade', path: `/api/trade/v1/contracts/${a.id}`, query: {} }),
    },
    {
        name: 'search_orders',
        description: 'Tìm đơn hàng (lọc theo trạng thái, hợp đồng, đối tác, chiều, ngày đặt). Tối đa 20 bản ghi.',
        inputSchema: z.object({
            status: orderStatus.optional(),
            contractId: uuid.optional().describe('Mã hợp đồng (UUID)'),
            partnerId: uuid.optional().describe('Mã đối tác (UUID)'),
            direction: direction.optional(),
            orderDateFrom: isoDate.optional().describe('Ngày đặt từ (yyyy-MM-dd)'),
            orderDateTo: isoDate.optional().describe('Ngày đặt đến (yyyy-MM-dd)'),
            limit: listLimit,
        }),
        build: (a) => ({ service: 'trade', path: '/api/trade/v1/orders', query: pick(a, ['status', 'contractId', 'partnerId', 'direction', 'orderDateFrom', 'orderDateTo', 'limit']) }),
        paged: true,
    },
    {
        name: 'get_order',
        description: 'Xem chi tiết một đơn hàng theo id (UUID).',
        inputSchema: z.object({ id: uuid.describe('Mã đơn hàng (UUID)') }),
        build: (a) => ({ service: 'trade', path: `/api/trade/v1/orders/${a.id}`, query: {} }),
    },
    {
        name: 'search_shipments',
        description: 'Tìm lô hàng (lọc theo trạng thái, đơn hàng, phương thức vận chuyển). Tối đa 20 bản ghi.',
        inputSchema: z.object({
            status: shipmentStatus.optional(),
            orderId: uuid.optional().describe('Mã đơn hàng (UUID)'),
            mode: z.enum(['SEA', 'AIR']).optional().describe('Phương thức: SEA (đường biển) hoặc AIR (hàng không)'),
            limit: listLimit,
        }),
        build: (a) => ({ service: 'logistics', path: '/api/logistics/v1/shipments', query: pick(a, ['status', 'orderId', 'mode', 'limit']) }),
        paged: true,
    },
    {
        name: 'get_shipment',
        description: 'Xem chi tiết một lô hàng theo id (UUID).',
        inputSchema: z.object({ id: uuid.describe('Mã lô hàng (UUID)') }),
        build: (a) => ({ service: 'logistics', path: `/api/logistics/v1/shipments/${a.id}`, query: {} }),
    },
    {
        name: 'get_account_summary',
        description: 'Tổng hợp công nợ phải thu (AR) hoặc phải trả (AP), có thể tính đến một ngày.',
        inputSchema: z.object({
            kind: z.enum(['AR', 'AP']).describe('Loại công nợ: AR (phải thu) hoặc AP (phải trả)'),
            asOf: isoDate.optional().describe('Tính đến ngày (yyyy-MM-dd)'),
        }),
        build: (a) => ({ service: 'finance', path: '/api/finance/v1/account-items/summary', query: pick(a, ['kind', 'asOf']) }),
    },
    {
        name: 'lookup_exchange_rate',
        description: 'Tra tỷ giá áp dụng cho một đồng tiền vào một ngày.',
        inputSchema: z.object({
            currency: currency.describe('Mã tiền tệ, ví dụ USD'),
            date: isoDate.describe('Ngày tra (yyyy-MM-dd)'),
        }),
        build: (a) => ({ service: 'finance', path: '/api/finance/v1/exchange-rates/lookup', query: pick(a, ['currency', 'date']) }),
    },
];

function pick(args: Record<string, any>, keys: string[]): Record<string, string | number | undefined> {
    const out: Record<string, string | number | undefined> = {};
    for (const key of keys) {
        if (args[key] !== undefined) out[key] = args[key];
    }
    return out;
}

export interface ToolResult {
    text: string;
    isError: boolean;
}

/** Chạy một tool: gọi API, rồi đổi kết quả hoặc lỗi thành văn bản cho model đọc. */
export async function runTool(
    tool: ToolDef,
    args: Record<string, any>,
    cfg: XnkConfig,
    fetchImpl?: FetchLike,
): Promise<ToolResult> {
    const req = tool.build(args);
    try {
        const data = await apiGet(cfg, req.service, req.path, req.query, fetchImpl);
        return { text: formatResult(data, tool.paged === true), isError: false };
    } catch (err) {
        return { text: explainError(err, req.service), isError: true };
    }
}

export function formatResult(data: unknown, paged: boolean): string {
    if (paged && Array.isArray(data) && data.length > MAX_LIMIT) {
        const head = data.slice(0, MAX_LIMIT);
        return JSON.stringify({ items: head, truncated: true, totalReturned: data.length, note: `Chỉ hiển thị ${MAX_LIMIT} bản ghi đầu` }, null, 2);
    }
    return JSON.stringify(data, null, 2);
}

export function explainError(err: unknown, service: XnkService): string {
    if (err instanceof XnkApiError) {
        const hints: Record<number, string> = {
            401: 'Token không hợp lệ hoặc đã hết hạn. Cấp lại XNK_BEARER_TOKEN.',
            403: 'Tài khoản không có quyền hoặc ngoài phạm vi chi nhánh cho thao tác này.',
            404: 'Không tìm thấy bản ghi với id đã cho.',
        };
        return [err.message, hints[err.status]].filter(Boolean).join('\n');
    }
    if (err instanceof XnkUnreachableError) {
        return `${err.message}\nKiểm tra ${service}-service đã chạy (docker compose / xnk-menu) và đúng cổng.`;
    }
    return err instanceof Error ? err.message : String(err);
}
