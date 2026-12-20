// PostToolUse: format file frontend vừa sửa bằng Prettier. Luôn exit 0 để không làm hỏng phiên.
// Java không format tự động (Maven khởi động chậm); dự án không có Spotless.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  try {
    const file = JSON.parse(input).tool_input?.file_path || '';
    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const rel = path.relative(path.join(root, 'frontend'), file).replace(/\\/g, '/');
    if (!file || !fs.existsSync(file) || rel.startsWith('..') || !/\.(ts|html|scss|json)$/.test(rel)) process.exit(0);
    const prettier = path.join(root, 'frontend', 'node_modules', 'prettier', 'bin', 'prettier.cjs');
    if (fs.existsSync(prettier)) {
      spawnSync(process.execPath, [prettier, '--write', file], { stdio: 'ignore' });
    }
  } catch { /* bỏ qua */ }
  process.exit(0);
});
