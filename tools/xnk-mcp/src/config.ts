export type XnkService = 'master' | 'trade' | 'logistics' | 'finance';

export interface XnkConfig {
    /** Gốc URL của từng service, mặc định là cổng local trong docker-compose. */
    baseUrls: Record<XnkService, string>;
    /** JWT của người dùng nội bộ (realm xnk-internal). Đọc từ biến môi trường, không hardcode. */
    token: string | undefined;
    timeoutMs: number;
}

const DEFAULTS: Record<XnkService, string> = {
    master: 'http://localhost:8081',
    trade: 'http://localhost:8082',
    logistics: 'http://localhost:8083',
    finance: 'http://localhost:8084',
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): XnkConfig {
    const token = env.XNK_BEARER_TOKEN?.trim() || undefined;
    const timeoutMs = Number(env.XNK_TIMEOUT_MS ?? '10000');
    return {
        baseUrls: {
            master: env.XNK_MASTER_URL ?? DEFAULTS.master,
            trade: env.XNK_TRADE_URL ?? DEFAULTS.trade,
            logistics: env.XNK_LOGISTICS_URL ?? DEFAULTS.logistics,
            finance: env.XNK_FINANCE_URL ?? DEFAULTS.finance,
        },
        token,
        timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 10000,
    };
}
