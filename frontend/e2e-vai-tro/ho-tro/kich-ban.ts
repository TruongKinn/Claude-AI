import { test as base, expect, type Page, type Route } from '@playwright/test';
import { permissionsOf, type Role } from './vai-tro';

export { expect };
export * from './vai-tro';

/** Mã chi nhánh và đối tác trong dữ liệu mẫu (fixture-master-data.api.ts, fixture-partner.api.ts). */
export const BRANCH_HN = '00000000-0000-4000-8000-000000000001';
export const BRANCH_HCM = '00000000-0000-4000-8000-000000000002';
export const PARTNER_A = '10000000-0000-4000-8000-00000000000a';

const TWO_BRANCHES: readonly Role[] = ['GIAM_DOC_XNK', 'KE_TOAN', 'QUAN_TRI'];

export interface CurrentUser {
  id: string;
  fullName: string;
  realm: 'INTERNAL' | 'PARTNER';
  locale: 'vi' | 'en';
  partnerId: string | null;
  roles: string[];
  permissions: string[];
  scopes: { branchIds: string[]; warehouseIds: string[] };
}

type ApiReply = { status?: number; json?: unknown };
type ApiHandler = (request: { url: URL; method: string; body: unknown }) => ApiReply | Promise<ApiReply>;

interface RoleFixtures {
  /**
   * Vào ứng dụng bằng một vai trò rồi mở `path`. Dữ liệu là bản mẫu trong bộ nhớ, đặt lại mỗi lần tải trang:
   * muốn giữ thay đổi vừa tạo thì bấm link trong ứng dụng, đừng gọi page.goto lần nữa.
   */
  vaoVai: (role: Role, path?: string, override?: Partial<CurrentUser>) => Promise<void>;
  /**
   * Giả lập một API gọi thẳng qua HTTP (màn hình không có dữ liệu mẫu, ví dụ /security, /encryption).
   * Gọi trước vaoVai. `path` so khớp chính xác hoặc theo RegExp trên pathname.
   */
  giaLapApi: (method: string, path: string | RegExp, handler: ApiHandler) => void;
}

function userOf(role: Role): CurrentUser {
  const partner = role === 'DOI_TAC';
  return {
    id: '20000000-0000-4000-8000-0000000000e2',
    fullName: `Kiểm thử ${role}`,
    realm: partner ? 'PARTNER' : 'INTERNAL',
    locale: partner ? 'en' : 'vi',
    partnerId: partner ? PARTNER_A : null,
    roles: [role],
    permissions: permissionsOf(role),
    scopes: {
      branchIds: partner ? [] : TWO_BRANCHES.includes(role) ? [BRANCH_HN, BRANCH_HCM] : [BRANCH_HN],
      warehouseIds: [],
    },
  };
}

function parseBody(route: Route): unknown {
  try {
    return route.request().postDataJSON();
  } catch {
    return route.request().postData();
  }
}

async function enterAs(page: Page, user: CurrentUser): Promise<void> {
  // Phiên của chế độ phát triển (AuthService.restoreDevSession). Token giả, không gửi tới máy chủ nào.
  await page.addInitScript((clientId) => {
    sessionStorage.setItem(
      `xnk.dev-session.${clientId}`,
      JSON.stringify({ accessToken: 'token-gia-lap', expiresAt: Date.now() + 3_600_000 }),
    );
  }, user.realm === 'PARTNER' ? 'fe-doitac' : 'fe-noibo');

  // Bật dữ liệu mẫu bằng cách sửa thẻ meta trong trang trả về; không đổi index.html của ứng dụng.
  await page.route(
    (url) => url.hostname === 'localhost' && !/\.\w+$/.test(url.pathname) && !/^\/(api\/|@)/.test(url.pathname),
    async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback();
      const response = await route.fetch();
      const html = await response.text();
      return route.fulfill({
        response,
        body: html.replace(/(name="xnk-data-source" content=)"api"/, '$1"fixture"'),
      });
    },
  );
}

export const test = base.extend<RoleFixtures & { apiHandlers: { method: string; path: string | RegExp; handler: ApiHandler }[] }>({
  apiHandlers: async ({}, use) => use([]),

  giaLapApi: async ({ apiHandlers }, use) =>
    // Khai báo sau được ưu tiên, để một test ghi đè giả lập dùng chung.
    use((method, path, handler) => void apiHandlers.unshift({ method, path, handler })),

  vaoVai: async ({ page, apiHandlers }, use) => {
    const pageErrors: string[] = [];
    const unmocked = new Set<string>();
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await use(async (role, path = '/', override = {}) => {
      const user = { ...userOf(role), ...override };
      await enterAs(page, user);
      await page.route(
        (url) => url.pathname.startsWith('/api/'),
        async (route) => {
          const request = route.request();
          const url = new URL(request.url());
          const method = request.method();
          const found = apiHandlers.find(
            (h) => h.method === method && (typeof h.path === 'string' ? h.path === url.pathname : h.path.test(url.pathname)),
          );
          if (found) {
            const reply = await found.handler({ url, method, body: parseBody(route) });
            return route.fulfill({ status: reply.status ?? 200, json: reply.json ?? null });
          }
          if (method === 'GET' && url.pathname === '/api/master/v1/me') return route.fulfill({ json: user });
          unmocked.add(`${method} ${url.pathname}`);
          return route.fulfill({ status: 404, json: { title: 'Chưa giả lập', status: 404 } });
        },
      );
      await page.goto(path);
    });

    expect(pageErrors, 'Lỗi JavaScript chưa bắt trên trang').toEqual([]);
    expect([...unmocked], 'API gọi thẳng mà test chưa giả lập (dùng giaLapApi)').toEqual([]);
  },
});
