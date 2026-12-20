---
description: Soạn commit message theo Conventional Commits từ thay đổi đã stage
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git commit:*)
---

1. Chạy `git diff --cached`. Nếu chưa stage gì, báo người dùng và dừng.
2. Xem `git log --oneline -10` để theo phong cách sẵn có.
3. Soạn message: `<type>(<scope>): <mô tả>`, tối đa 72 ký tự, thể mệnh lệnh. Scope là `backend`, `frontend`, hoặc tên module/feature.
4. Thân message (nếu cần) giải thích *tại sao*. Có thay đổi phá vỡ thì thêm `BREAKING CHANGE:`.
5. Hiển thị message, chờ xác nhận rồi mới chạy `git commit`.
