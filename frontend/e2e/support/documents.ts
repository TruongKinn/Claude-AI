import { randomUUID } from 'node:crypto';
import { expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test';
import { credentialsFromEnv, loginWithKeycloak, type LoginCredentials } from './login';

/** Chuẩn bị dữ liệu chứng từ qua API cho kịch bản đầu cuối. Mỗi lần chạy tạo thêm một chứng từ ở môi trường đích. */

const DOCUMENTS = '/api/logistics/v1/documents';

export interface SubmittedDocument {
  id: string;
  /** ETag sau khi nộp, gửi lại trong If-Match khi từ chối. */
  etag: string;
}

/**
 * Tài khoản theo vai: E2E_<VAI>_USERNAME và E2E_<VAI>_PASSWORD. Thiếu thì dùng tên mặc định và E2E_PASSWORD
 * (các tài khoản mẫu được seed chung một mật khẩu).
 */
export function roleCredentials(
  role: 'CREATOR' | 'APPROVER',
  defaultUsername: string,
): LoginCredentials {
  return {
    username: process.env[`E2E_${role}_USERNAME`] ?? defaultUsername,
    password: process.env[`E2E_${role}_PASSWORD`] ?? credentialsFromEnv().password,
  };
}

/** Đăng nhập trên trang và lấy header Authorization từ lời gọi API đầu tiên của ứng dụng. */
export async function loginForApi(page: Page, credentials: LoginCredentials): Promise<string> {
  const apiCall = page.waitForRequest(
    (r) => r.url().includes('/api/') && !!r.headers()['authorization'],
  );
  await loginWithKeycloak(page, credentials);
  return (await apiCall).headers()['authorization'];
}

async function okJson<T>(response: APIResponse, step: string): Promise<T> {
  expect(response.ok(), `${step}: HTTP ${response.status()} ${await response.text()}`).toBeTruthy();
  return (await response.json()) as T;
}

/** Lập chứng từ cho một đơn đã duyệt, đính kèm tệp PDF, chờ quét sạch rồi nộp. */
export async function createSubmittedDocument(
  request: APIRequestContext,
  authorization: string,
): Promise<SubmittedDocument> {
  const headers = { Authorization: authorization };

  const orders = await okJson<{ items: { id: string }[] }>(
    await request.get('/api/trade/v1/orders?status=APPROVED&limit=20', { headers }),
    'Lấy đơn đã duyệt',
  );
  expect(orders.items.length, 'Người lập không có đơn đã duyệt nào trong phạm vi').toBeGreaterThan(
    0,
  );

  // Đơn vừa duyệt có thể chưa đồng bộ sang logistics, nên thử lần lượt.
  let created: APIResponse | undefined;
  for (const order of orders.items) {
    created = await request.post(DOCUMENTS, {
      headers: { ...headers, 'Idempotency-Key': randomUUID() },
      data: { type: 'COMMERCIAL_INVOICE', orderId: order.id, note: 'Chứng từ thử e2e' },
    });
    if (created.ok()) break;
  }
  const { id } = await okJson<{ id: string }>(created!, 'Lập chứng từ');
  const url = `${DOCUMENTS}/${id}`;

  await okJson(
    await request.post(`${url}/files`, {
      headers,
      multipart: {
        file: {
          name: 'e2e.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
        },
      },
    }),
    'Tải tệp',
  );

  // Chỉ nộp được khi tệp đã quét sạch; việc quét chạy nền.
  await expect
    .poll(
      async () => {
        const doc = await okJson<{ files: { scanStatus: string }[] }>(
          await request.get(url, { headers }),
          'Đọc chứng từ',
        );
        return doc.files.map((f) => f.scanStatus).join();
      },
      { message: 'Chờ quét mã độc', timeout: 60_000, intervals: [1_000, 2_000] },
    )
    .toBe('CLEAN');

  const current = await request.get(url, { headers });
  const submitted = await request.post(`${url}/submit`, {
    headers: { ...headers, 'If-Match': current.headers()['etag'], 'Idempotency-Key': randomUUID() },
  });
  await okJson(submitted, 'Nộp chứng từ');
  return { id, etag: submitted.headers()['etag'] };
}

/** Từ chối chứng từ đang chờ duyệt. Người từ chối phải khác người lập và người nộp. */
export async function rejectDocument(
  request: APIRequestContext,
  authorization: string,
  document: SubmittedDocument,
  reason: string,
): Promise<void> {
  await okJson(
    await request.post(`${DOCUMENTS}/${document.id}/reject`, {
      headers: { Authorization: authorization, 'If-Match': document.etag },
      data: { reason },
    }),
    'Từ chối chứng từ',
  );
}
