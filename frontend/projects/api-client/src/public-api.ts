/*
 * Public API Surface of api-client.
 * Mỗi service được xuất dưới namespace riêng để tránh trùng tên model (Money, Problem, ...).
 * Mã trong lib/ do scripts/generate-api-client.mjs sinh ra, không sửa tay.
 */

export * as AiApprovalService from './lib/ai-approval';
export * as FinanceService from './lib/finance-service';
export * as LogisticsService from './lib/logistics-service';
export * as MasterService from './lib/master-service';
export * as PlatformService from './lib/platform-service';
export * as TradeService from './lib/trade-service';
