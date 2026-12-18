import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Kiểm thử đơn vị cho thư viện shared-ui và logic của fe-noibo (không chạy trình duyệt thật).
// Chạy: npm run test:unit (hoặc npx vitest run).
// Alias trỏ thẳng về mã nguồn (tsconfig trỏ tới dist/ chỉ dùng cho ng build).
export default defineConfig({
  resolve: {
    alias: {
      'shared-ui': fileURLToPath(new URL('./projects/shared-ui/src/public-api.ts', import.meta.url)),
      'api-client': fileURLToPath(new URL('./projects/api-client/src/public-api.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['projects/shared-ui/src/**/*.spec.ts', 'projects/fe-noibo/src/**/*.unit.spec.ts', 'projects/fe-doitac/src/**/*.unit.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    globals: false,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['projects/shared-ui/src/lib/**/*.ts'],
      exclude: ['**/*.spec.ts', '**/public-api.ts'],
    },
  },
});
