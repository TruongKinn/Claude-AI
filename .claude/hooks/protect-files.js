// PreToolUse: chặn sửa file bí mật và migration Flyway đã commit.
// Exit 2 = chặn; stderr được gửi lại cho Claude. Chạy bằng Node nên dùng được trên Windows.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  let file = '';
  try { file = JSON.parse(input).tool_input?.file_path || ''; } catch { process.exit(0); }
  if (!file) process.exit(0);
  const norm = file.replace(/\\/g, '/');
  const base = path.basename(norm);

  const secret =
    /^\.env(\..*)?$/.test(base) && base !== '.env.example' ||
    /\.(pem|key|p12|jks)$/.test(base) ||
    /^kubeconfig/.test(base) ||
    /\/secrets\//.test(norm);
  if (secret) {
    console.error(`Bị chặn: không sửa file bí mật (${base}). Hãy cập nhật .env.example nếu cần.`);
    process.exit(2);
  }

  if (/\/db\/migration\/V[^/]*\.sql$/.test(norm) && fs.existsSync(file)) {
    try {
      const dir = path.dirname(file);
      execFileSync('git', ['ls-files', '--error-unmatch', file], { cwd: dir, stdio: 'ignore' });
      console.error(`Bị chặn: ${base} đã được commit. Hãy tạo migration V mới với số kế tiếp.`);
      process.exit(2);
    } catch { /* chưa tracked hoặc không phải git repo: cho phép */ }
  }
  process.exit(0);
});
