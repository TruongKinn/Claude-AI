---
paths:
  - "backend/**/db/migration/**"
  - "backend/**/*Repository.java"
  - "backend/**/*Entity.java"
---

# Quy tắc Database / Flyway / JPA

- Migration nằm ở `backend/<module>/src/main/resources/db/migration/`, tên `V<n>__<mô_tả>.sql`, số tăng dần, không trùng trong cùng module.
- Migration đã commit là bất biến. Cần sửa thì tạo V mới.
- `ddl-auto` là `validate` hoặc `none`. Schema chỉ đổi qua migration.
- Đổi phá vỡ (đổi tên, xoá cột) làm nhiều bước: thêm mới, chuyển dữ liệu, xoá cũ ở bản sau.
- Tên bảng, cột `snake_case`. Khoá ngoại tạo index.
- Quan hệ JPA mặc định `LAZY`. Tránh N+1 bằng `@EntityGraph` hoặc `JOIN FETCH`.
- `spring.jpa.open-in-view=false`.
- Không nối chuỗi SQL. Dùng tham số đặt tên.
