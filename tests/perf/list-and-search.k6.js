// Kiểm tra độ trễ danh sách và tìm kiếm (SC-004, plan.md Performance Goals).
//
// Ngưỡng:
//   - SC-004 (thao tác mở danh sách và tìm kiếm): 95% yêu cầu dưới 1 giây.
//   - Ngưỡng 95% thao tác nghiệp vụ dưới 0,5 giây không nằm trong script này (cần kịch bản riêng).
//   Các mục tiêu này là đề xuất ban đầu, chờ xác nhận (spec.md SC-004).
//
// Cách chạy (cần k6 đã cài, https://grafana.com/docs/k6/latest/set-up/):
//   k6 run -e K6_TOKEN=<access token> tests/perf/list-and-search.k6.js
//   k6 run -e K6_TOKEN=... -e TRADE_URL=http://localhost:8082 -e PLATFORM_URL=http://localhost:8085 \
//          -e SEARCH_TERMS=HD,SKU-PERF,Partner tests/perf/list-and-search.k6.js
//
// Token: lấy từ Keycloak (realm xnk-internal, người dùng có quyền order:read và report:view).
// Không ghi token vào script hay vào repo. Chỉ truyền qua biến môi trường K6_TOKEN.
//
// Dữ liệu: cần ít nhất vài nghìn đơn (ví dụ sau khi nhập tệp tạo bởi generate-orders-xlsx.mjs) để phép đo có ý nghĩa.

import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const TRADE_URL = __ENV.TRADE_URL || 'http://localhost:8082';
const PLATFORM_URL = __ENV.PLATFORM_URL || 'http://localhost:8085';
const TOKEN = __ENV.K6_TOKEN || '';
const SEARCH_TERMS = (__ENV.SEARCH_TERMS || 'HD,SKU,Partner').split(',').map((s) => s.trim()).filter(Boolean);
const LIST_LIMIT = Number(__ENV.LIST_LIMIT || 20);
const MAX_VUS = Number(__ENV.MAX_VUS || 50); // plan.md R30: 50 người dùng đồng thời

if (!TOKEN) {
  throw new Error('Thiếu biến môi trường K6_TOKEN (access token Keycloak). Xem comment đầu tệp.');
}

const listDuration = new Trend('list_duration', true);
const searchDuration = new Trend('search_duration', true);

export const options = {
  scenarios: {
    list_orders: {
      executor: 'ramping-vus',
      exec: 'listOrders',
      startVUs: 1,
      stages: [
        { duration: '1m', target: Math.ceil(MAX_VUS / 2) },
        { duration: '3m', target: Math.ceil(MAX_VUS / 2) },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '15s',
    },
    search: {
      executor: 'ramping-vus',
      exec: 'search',
      startVUs: 1,
      stages: [
        { duration: '1m', target: Math.ceil(MAX_VUS / 2) },
        { duration: '3m', target: Math.ceil(MAX_VUS / 2) },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '15s',
    },
  },
  thresholds: {
    // SC-004: 95% yêu cầu danh sách và tìm kiếm dưới 1 giây; lỗi dưới 1%.
    'http_req_duration{op:list}': ['p(95)<1000'],
    'http_req_duration{op:search}': ['p(95)<1000'],
    'http_req_failed{op:list}': ['rate<0.01'],
    'http_req_failed{op:search}': ['rate<0.01'],
  },
};

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/json',
};

// Danh sách đơn theo cursor (trade-service: GET /api/trade/v1/orders, limit, cursor).
export function listOrders() {
  group('danh sách đơn hàng (trang đầu)', () => {
    const res = http.get(`${TRADE_URL}/api/trade/v1/orders?limit=${LIST_LIMIT}`, {
      headers,
      tags: { op: 'list' },
    });
    listDuration.add(res.timings.duration);
    check(res, {
      'list: HTTP 200': (r) => r.status === 200,
    });

    // Đi thêm một trang khi có cursor, để đo cả truy vấn có keyset.
    const body = res.status === 200 ? res.json() : null;
    const next = body && body.nextCursor;
    if (next) {
      const res2 = http.get(
        `${TRADE_URL}/api/trade/v1/orders?limit=${LIST_LIMIT}&cursor=${encodeURIComponent(next)}`,
        { headers, tags: { op: 'list' } },
      );
      listDuration.add(res2.timings.duration);
      check(res2, { 'list trang 2: HTTP 200': (r) => r.status === 200 });
    }
  });
  sleep(Math.random() * 2 + 1); // nghỉ 1–3 giây giữa các thao tác, giống người dùng thật
}

// Tìm kiếm toàn cục (platform-service: GET /api/platform/v1/search, q tối thiểu 2 ký tự).
export function search() {
  const term = SEARCH_TERMS[Math.floor(Math.random() * SEARCH_TERMS.length)];
  group('tìm kiếm', () => {
    const res = http.get(`${PLATFORM_URL}/api/platform/v1/search?q=${encodeURIComponent(term)}&limit=20`, {
      headers,
      tags: { op: 'search' },
    });
    searchDuration.add(res.timings.duration);
    check(res, {
      'search: HTTP 200': (r) => r.status === 200,
    });
  });
  sleep(Math.random() * 2 + 1);
}
