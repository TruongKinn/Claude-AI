---
description: Review thay đổi hiện tại so với một nhánh
argument-hint: "[nhánh so sánh, mặc định main]"
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Read, Grep, Glob
---

Nhánh so sánh: "$ARGUMENTS". Nếu để trống thì dùng `main`.

1. Chạy `git status` và `git diff <nhánh>...HEAD` cùng `git diff HEAD` để lấy danh sách thay đổi.
2. Với mỗi file, kiểm tra theo `.claude/rules/*.md` áp dụng cho đường dẫn đó.
3. Gộp kết quả:
   - **Phải sửa**: bug, lỗ hổng bảo mật, sai nghiệp vụ, sửa migration đã commit, lộ secret
   - **Nên sửa**: vi phạm quy ước, thiếu test, vấn đề hiệu năng
   - **Gợi ý**: cải thiện nhỏ
   Mỗi mục ghi `file:dòng`, vấn đề, cách sửa.
4. Không tự sửa code. Hỏi người dùng muốn sửa mục nào.
