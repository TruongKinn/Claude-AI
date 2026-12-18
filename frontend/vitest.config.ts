import { defineConfig } from 'vitest/config';

// Kiểm thử đơn vị cho thư viện shared-ui (không chạy trình duyệt thật).
// Chạy: npm run test:unit (hoặc npx vitest run).
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['projects/shared-ui/src/**/*.spec.ts'],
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
