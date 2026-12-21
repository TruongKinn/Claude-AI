import type { XnkConfig, XnkService } from './config.js';

/** Lỗi HTTP từ service XNK (status khác 2xx). */
export class XnkApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = 'XnkApiError';
    }
}

/** Lỗi không gọi được service (chưa chạy, sai cổng, hết thời gian chờ). */
export class XnkUnreachableError extends Error {
    constructor(
        readonly service: XnkService,
        readonly baseUrl: string,
        cause: unknown,
    ) {
        super(`Không kết nối được ${service}-service tại ${baseUrl}: ${describe(cause)}`);
        this.name = 'XnkUnreachableError';
    }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const MAX_ERROR_BODY = 500;

function describe(cause: unknown): string {
    if (cause instanceof Error) {
        const code = (cause as NodeJS.ErrnoException & { cause?: { code?: string } }).cause?.code;
        return code ? `${cause.message} (${code})` : cause.message;
    }
    return String(cause);
}

/**
 * GET JSON từ một service XNK, gửi Bearer token của người dùng.
 * Query có giá trị undefined sẽ bị bỏ qua.
 */
export async function apiGet(
    cfg: XnkConfig,
    service: XnkService,
    path: string,
    query: Record<string, string | number | undefined> = {},
    fetchImpl: FetchLike = fetch,
): Promise<unknown> {
    if (!cfg.token) {
        throw new Error('Thiếu biến môi trường XNK_BEARER_TOKEN (JWT của người dùng nội bộ).');
    }
    const baseUrl = cfg.baseUrls[service];
    const url = new URL(path, baseUrl);
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) url.searchParams.set(key, String(value));
    }

    let res: Response;
    try {
        res = await fetchImpl(url.toString(), {
            method: 'GET',
            headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(cfg.timeoutMs),
        });
    } catch (cause) {
        throw new XnkUnreachableError(service, baseUrl, cause);
    }

    if (!res.ok) {
        const body = (await res.text().catch(() => '')).slice(0, MAX_ERROR_BODY);
        throw new XnkApiError(res.status, `HTTP ${res.status} từ ${service}-service${body ? `: ${body}` : ''}`);
    }
    return res.json();
}
