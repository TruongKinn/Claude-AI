---
paths:
  - "frontend/src/**/*.ts"
  - "frontend/src/**/*.html"
  - "frontend/src/**/*.scss"
  - "frontend/projects/**/*.ts"
  - "frontend/projects/**/*.html"
---

# Quy tắc Angular (frontend XNK)

- Standalone component, `ChangeDetectionStrategy.OnPush`.
- Dùng `input()`, `output()`, `inject()`. Dùng `@if`, `@for` (có `track`) thay cho `*ngIf`, `*ngFor`.
- State dùng `signal`, giá trị dẫn xuất dùng `computed`.
- Component không gọi `HttpClient` trực tiếp. Gọi qua service của feature hoặc `projects/api-client`.
- Không để `any`. `strict` TypeScript.
- Dùng component có sẵn trong `projects/shared-ui` trước khi tự viết.
- Chuỗi hiển thị cho người dùng đi qua i18n. Chạy `node scripts/check-i18n.mjs` sau khi thêm chuỗi.
- Không `bypassSecurityTrust*`, không `innerHTML` với dữ liệu người dùng.
- Không sửa code trong `projects/api-client` bằng tay. Sinh lại bằng `npm run generate:api-client`.
