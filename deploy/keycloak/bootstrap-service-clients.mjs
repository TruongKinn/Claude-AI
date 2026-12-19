// Tạo hoặc đồng bộ hai client dùng cho giao tiếp giữa các service. Chạy sau khi Keycloak đã nạp realm:
//   Bash:        set -a; . deploy/.env; set +a; node deploy/keycloak/bootstrap-service-clients.mjs
//   PowerShell:  nạp biến từ deploy/.env vào môi trường rồi chạy node deploy/keycloak/bootstrap-service-clients.mjs
//
// Vì sao cần script: file realm không chứa secret, và realm master không nạp lại từ file.
//  - svc-internal (realm xnk-internal): có trong file realm, script đặt secret = SVC_INTERNAL_CLIENT_SECRET.
//  - xnk-master-admin (realm master): script tạo client với tài khoản dịch vụ chỉ có quyền quản lý người dùng
//    và realm của hai realm nghiệp vụ (không phải quyền admin toàn cục).
// Chạy lại nhiều lần không gây hại. Secret chỉ lấy từ biến môi trường, không in ra.

const base = process.env.KEYCLOAK_BASE_URL || 'http://localhost:8080';
const need = (n) => {
  const v = process.env[n];
  if (!v) throw new Error(`Thiếu biến môi trường ${n} (đặt trong deploy/.env)`);
  return v;
};
const adminUser = need('KC_BOOTSTRAP_ADMIN_USERNAME');
const adminPass = need('KC_BOOTSTRAP_ADMIN_PASSWORD');
const masterAdminId = process.env.KEYCLOAK_ADMIN_CLIENT_ID || 'xnk-master-admin';
const masterAdminSecret = need('KEYCLOAK_ADMIN_CLIENT_SECRET');
const svcSecret = need('SVC_INTERNAL_CLIENT_SECRET');

const tokenRes = await fetch(`${base}/realms/master/protocol/openid-connect/token`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: adminUser, password: adminPass }),
});
if (!tokenRes.ok) throw new Error(`Không đăng nhập được quản trị Keycloak (HTTP ${tokenRes.status})`);
const token = (await tokenRes.json()).access_token;

async function api(method, path, body) {
  const res = await fetch(`${base}/admin/realms${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json };
}
const ok = (r, what) => {
  if (r.status >= 300) throw new Error(`${what} thất bại (HTTP ${r.status})`);
  return r;
};

// 1) xnk-master-admin ở realm master
let admin = (await api('GET', `/master/clients?clientId=${masterAdminId}`)).json[0];
if (!admin) {
  ok(await api('POST', '/master/clients', {
    clientId: masterAdminId, enabled: true, publicClient: false, serviceAccountsEnabled: true,
    standardFlowEnabled: false, directAccessGrantsEnabled: false,
    clientAuthenticatorType: 'client-secret', secret: masterAdminSecret,
  }), 'Tạo xnk-master-admin');
  admin = (await api('GET', `/master/clients?clientId=${masterAdminId}`)).json[0];
  console.log('Đã tạo', masterAdminId);
} else {
  admin.secret = masterAdminSecret;
  ok(await api('PUT', `/master/clients/${admin.id}`, admin), 'Cập nhật secret xnk-master-admin');
  console.log('Đã đồng bộ secret', masterAdminId);
}
const serviceAccount = ok(await api('GET', `/master/clients/${admin.id}/service-account-user`), 'Đọc tài khoản dịch vụ').json;
for (const realmClient of ['xnk-internal-realm', 'xnk-partner-realm']) {
  const rc = (await api('GET', `/master/clients?clientId=${realmClient}`)).json[0];
  if (!rc) throw new Error(`Không thấy client ${realmClient}; kiểm tra Keycloak đã nạp cả hai realm chưa`);
  const wanted = ['manage-users', 'view-users', 'manage-realm', 'view-realm'];
  const roles = (await api('GET', `/master/clients/${rc.id}/roles`)).json.filter((r) => wanted.includes(r.name));
  ok(await api('POST', `/master/users/${serviceAccount.id}/role-mappings/clients/${rc.id}`, roles), `Gán quyền ${realmClient}`);
}

// 2) svc-internal ở realm xnk-internal
const svc = (await api('GET', '/xnk-internal/clients?clientId=svc-internal')).json[0];
if (!svc) throw new Error('Không thấy client svc-internal; kiểm tra file realm đã nạp chưa');
svc.secret = svcSecret;
ok(await api('PUT', `/xnk-internal/clients/${svc.id}`, svc), 'Cập nhật secret svc-internal');
console.log('Đã đồng bộ secret svc-internal');

// 3) kiểm tra lấy được token
async function grant(realm, id, secret) {
  const res = await fetch(`${base}/realms/${realm}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
  });
  return res.status;
}
const results = { [masterAdminId]: await grant('master', masterAdminId, masterAdminSecret), 'svc-internal': await grant('xnk-internal', 'svc-internal', svcSecret) };
console.log('Kiểm tra client_credentials:', JSON.stringify(results));
if (Object.values(results).some((s) => s !== 200)) process.exit(1);
