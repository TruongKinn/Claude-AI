// Sinh client Angular từ contracts/openapi/*.yaml vào projects/api-client/src/lib/<service>/.
// Không sửa tay các tệp sinh ra: chạy lại script này khi contract thay đổi.
// Chạy: npm run generate:api-client (cần Java 21 trên PATH hoặc JAVA_HOME).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(frontendDir, '..');
const specDir = join(repoRoot, 'specs', '001-xnk-trade-management', 'contracts', 'openapi');
const outRoot = join(frontendDir, 'projects', 'api-client', 'src', 'lib');
const cli = join(frontendDir, 'node_modules', '@openapitools', 'openapi-generator-cli', 'main.js');
const config = JSON.parse(
  (await import('node:fs')).readFileSync(join(frontendDir, 'openapitools.json'), 'utf8'),
);
const gen = config['generator-cli'].generators['typescript-angular'];
const props = Object.entries(gen.additionalProperties)
  .map(([k, v]) => `${k}=${v}`)
  .join(',');

if (!existsSync(cli)) {
  console.error('Thiếu @openapitools/openapi-generator-cli. Chạy npm install trong frontend/.');
  process.exit(1);
}

const specs = readdirSync(specDir)
  .filter((f) => f.endsWith('.yaml') && f !== 'common.yaml')
  .sort();

for (const file of specs) {
  const service = basename(file, '.yaml');
  const out = join(outRoot, service);
  // Xóa bản sinh cũ để tránh tệp mồ côi khi contract bỏ endpoint.
  rmSync(out, { recursive: true, force: true });
  const args = [
    cli,
    'generate',
    '-i', join(specDir, file),
    '-g', gen.generatorName,
    '-o', out,
    '--additional-properties', props,
    '--skip-validate-spec',
  ];
  console.log(`[generate] ${service}`);
  const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: frontendDir });
  if (r.status !== 0) {
    console.error(`Sinh client thất bại cho ${service}`);
    process.exit(r.status ?? 1);
  }
  // Bỏ tệp script git của generator, không dùng trong dự án.
  rmSync(join(out, 'git_push.sh'), { force: true });
}
console.log(`Đã sinh ${specs.length} service vào ${outRoot}`);
