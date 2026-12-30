// Agent dùng để nạp kế hoạch và cập nhật tiến độ. Không có lệnh duyệt: duyệt là việc của người, trên màn hình.
// XNK_TOKEN: access token của tài khoản QUAN_TRI. XNK_API_URL: mặc định http://localhost:8085.
//   node scripts/roadmap.mjs push
//   node scripts/roadmap.mjs list
//   node scripts/roadmap.mjs set M1.1 REVIEW "bằng chứng" --agent=sub-1
import { readFile } from 'node:fs/promises';

const base = `${process.env.XNK_API_URL ?? 'http://localhost:8085'}/api/platform/v1/roadmap`;
const args = process.argv.slice(2);
const agent = args.find((a) => a.startsWith('--agent='))?.slice(8) ?? null;
const [command, code, status, note] = args.filter((a) => !a.startsWith('--'));

async function call(method, path = '', body) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${process.env.XNK_TOKEN}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

try {
  if (!process.env.XNK_TOKEN) throw new Error('Thiếu biến môi trường XNK_TOKEN');
  if (command === 'push') {
    const plan = JSON.parse(await readFile(new URL('../docs/roadmap.json', import.meta.url), 'utf8'));
    console.log(`Đã nạp ${(await call('PUT', '', plan)).items.length} việc`);
  } else if (command === 'list') {
    for (const i of (await call('GET')).items) console.log(`${i.code}\t${i.status}\t${i.title}${i.note ? `\t(${i.note})` : ''}`);
  } else if (command === 'set' && code && status) {
    const item = await call('PUT', `/items/${encodeURIComponent(code)}/status`, { status, agent, note: note ?? null });
    console.log(`${item.code} -> ${item.status}`);
  } else {
    throw new Error('Cách dùng: push | list | set <mã> <TODO|IN_PROGRESS|REVIEW|BLOCKED> [ghi chú] [--agent=tên]');
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
