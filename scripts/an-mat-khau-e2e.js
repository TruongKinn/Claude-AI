// Dọn file sau khi ghi bằng codegen:
// - bỏ lệnh mở thẳng địa chỉ đăng nhập Keycloak (mã trong đó chỉ dùng một lần, chạy lại sẽ không đăng nhập được);
// - thay mật khẩu đã gõ bằng biến môi trường, để file .spec.ts không chứa mật khẩu.
// Cách dùng: node scripts/an-mat-khau-e2e.js <file>   (mật khẩu đọc từ E2E_PASSWORD, không in ra)
const fs = require('fs');

const file = process.argv[2];
const password = process.env.E2E_PASSWORD;

if (!file || !fs.existsSync(file)) {
  console.log('Chua ghi duoc file nao.');
  process.exit(0);
}

console.log(`Da luu: ${file}`);

const recorded = fs.readFileSync(file, 'utf8');
const replayable = recorded.replace(/^.*page\.goto\([^\n]*\/protocol\/openid-connect\/[^\n]*\n/gm, '');
if (replayable !== recorded) fs.writeFileSync(file, replayable);
if (password) {
  const quoted = `'${password.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const source = fs.readFileSync(file, 'utf8');
  const masked = source.split(quoted).join("process.env['E2E_PASSWORD']!");
  if (masked !== source) {
    fs.writeFileSync(file, masked);
    console.log('Da thay mat khau trong file bang bien moi truong.');
  }
}
