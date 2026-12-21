import { describe, expect, it, vi } from 'vitest';
import { loadConfig, type XnkConfig } from '../src/config.js';
import { runTool, TOOLS, formatResult, MAX_LIMIT } from '../src/tools.js';

const cfg: XnkConfig = {
    baseUrls: {
        master: 'http://m',
        trade: 'http://trade:8082',
        logistics: 'http://log:8083',
        finance: 'http://fin:8084',
    },
    token: 'test-token',
    timeoutMs: 1000,
};

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const tool = (name: string) => {
    const t = TOOLS.find((x) => x.name === name);
    if (!t) throw new Error(`no tool ${name}`);
    return t;
};

describe('loadConfig', () => {
    it('dùng cổng mặc định khi không có biến môi trường', () => {
        const c = loadConfig({});
        expect(c.baseUrls.trade).toBe('http://localhost:8082');
        expect(c.baseUrls.finance).toBe('http://localhost:8084');
        expect(c.token).toBeUndefined();
    });

    it('đọc token và URL từ biến môi trường', () => {
        const c = loadConfig({ XNK_BEARER_TOKEN: ' abc ', XNK_TRADE_URL: 'http://x:1' });
        expect(c.token).toBe('abc');
        expect(c.baseUrls.trade).toBe('http://x:1');
    });
});

describe('runTool', () => {
    it('gọi đúng path, truyền query và Bearer token', async () => {
        const fetchMock = vi.fn(async () => jsonResponse([{ id: 1 }]));
        const res = await runTool(tool('search_orders'), { status: 'APPROVED', direction: 'IMPORT' }, cfg, fetchMock);

        expect(res.isError).toBe(false);
        const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(url).toBe('http://trade:8082/api/trade/v1/orders?status=APPROVED&direction=IMPORT');
        expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-token');
        expect(init.method).toBe('GET');
    });

    it('get_order đưa id vào path', async () => {
        const id = '11111111-1111-1111-1111-111111111111';
        const fetchMock = vi.fn(async () => jsonResponse({ id }));
        await runTool(tool('get_order'), { id }, cfg, fetchMock);
        expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`http://trade:8082/api/trade/v1/orders/${id}`);
    });

    it('get_shipment gọi logistics-service', async () => {
        const id = '22222222-2222-2222-2222-222222222222';
        const fetchMock = vi.fn(async () => jsonResponse({}));
        await runTool(tool('get_shipment'), { id }, cfg, fetchMock);
        expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`http://log:8083/api/logistics/v1/shipments/${id}`);
    });

    it('lookup_exchange_rate gọi finance-service với currency và date', async () => {
        const fetchMock = vi.fn(async () => jsonResponse({ rate: 25000 }));
        await runTool(tool('lookup_exchange_rate'), { currency: 'USD', date: '2026-12-01' }, cfg, fetchMock);
        expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
            'http://fin:8084/api/finance/v1/exchange-rates/lookup?currency=USD&date=2026-12-01',
        );
    });

    it('báo lỗi rõ khi thiếu token, không gọi mạng', async () => {
        const fetchMock = vi.fn(async () => jsonResponse({}));
        const res = await runTool(tool('get_contract'), { id: '33333333-3333-3333-3333-333333333333' }, { ...cfg, token: undefined }, fetchMock);
        expect(res.isError).toBe(true);
        expect(res.text).toContain('XNK_BEARER_TOKEN');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('ánh xạ 401 và 403 thành gợi ý hành động', async () => {
        const r401 = await runTool(tool('search_contracts'), {}, cfg, async () => new Response('expired', { status: 401 }));
        expect(r401.isError).toBe(true);
        expect(r401.text).toContain('HTTP 401');
        expect(r401.text).toContain('hết hạn');

        const r403 = await runTool(tool('search_contracts'), {}, cfg, async () => new Response('', { status: 403 }));
        expect(r403.text).toContain('không có quyền');
    });

    it('báo lỗi kết nối khi service không chạy', async () => {
        const fetchMock = async () => {
            throw new TypeError('fetch failed');
        };
        const res = await runTool(tool('search_orders'), {}, cfg, fetchMock);
        expect(res.isError).toBe(true);
        expect(res.text).toContain('Không kết nối được trade-service');
        expect(res.text).toContain('http://trade:8082');
    });
});

describe('formatResult', () => {
    it('cắt danh sách về tối đa 20 bản ghi và ghi chú', () => {
        const data = Array.from({ length: 35 }, (_, i) => ({ i }));
        const out = JSON.parse(formatResult(data, true));
        expect(out.items).toHaveLength(MAX_LIMIT);
        expect(out.truncated).toBe(true);
        expect(out.totalReturned).toBe(35);
    });

    it('không cắt khi tool không phân trang', () => {
        const data = Array.from({ length: 25 }, (_, i) => ({ i }));
        expect(JSON.parse(formatResult(data, false))).toHaveLength(25);
    });
});

describe('validation schema', () => {
    it('từ chối UUID sai, enum sai, ngày sai và tiền tệ sai', () => {
        expect(tool('get_order').inputSchema.safeParse({ id: 'abc' }).success).toBe(false);
        expect(tool('search_orders').inputSchema.safeParse({ status: 'NOPE' }).success).toBe(false);
        expect(tool('search_contracts').inputSchema.safeParse({ signedDateFrom: '01/12/2026' }).success).toBe(false);
        expect(tool('lookup_exchange_rate').inputSchema.safeParse({ currency: 'usd', date: '2026-12-01' }).success).toBe(false);
    });

    it('chấp nhận tham số hợp lệ', () => {
        expect(tool('lookup_exchange_rate').inputSchema.safeParse({ currency: 'USD', date: '2026-12-01' }).success).toBe(true);
        expect(tool('search_shipments').inputSchema.safeParse({ mode: 'SEA', limit: 5 }).success).toBe(true);
    });

    it('giới hạn limit tối đa 20', () => {
        expect(tool('search_orders').inputSchema.safeParse({ limit: 21 }).success).toBe(false);
    });

    it('không có tool nào ghi (đều là GET)', () => {
        for (const t of TOOLS) {
            expect(t.name).toMatch(/^(search_|get_|lookup_)/);
        }
        expect(TOOLS).toHaveLength(8);
    });
});
