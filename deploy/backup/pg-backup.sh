#!/usr/bin/env bash
# Sao lưu hằng ngày cơ sở dữ liệu XNK bằng pg_dump định dạng custom (research.md R31, FR-038).
#
# Biến môi trường (KHÔNG ghi mật khẩu vào script):
#   PGHOST, PGPORT, PGUSER, PGPASSWORD (libpq đọc trực tiếp), PGDATABASE (mặc định xnk)
#   BACKUP_DIR              thư mục đích (mặc định deploy/backup/out, đã nằm trong .gitignore)
#   BACKUP_RETENTION_DAYS   số ngày giữ bản sao lưu (mặc định 14)
#   WAL_ARCHIVE_DIR         (tùy chọn) thư mục WAL đã gắn ra host; các đoạn mới được sao sang BACKUP_DIR/wal
#
# Cách dùng: đặt biến môi trường rồi chạy  bash deploy/backup/pg-backup.sh
# Lên lịch hằng ngày bằng cron hoặc Task Scheduler (ngoài phạm vi file này).

set -euo pipefail

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() { log "LỖI: $*"; exit 1; }

command -v pg_dump >/dev/null 2>&1 || die "Thiếu pg_dump trong PATH"
command -v pg_restore >/dev/null 2>&1 || die "Thiếu pg_restore trong PATH"

PGDATABASE="${PGDATABASE:-xnk}"
export PGDATABASE
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$SCRIPT_DIR/out}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

if [[ ! "$RETENTION_DAYS" =~ ^[0-9]+$ ]]; then
  die "BACKUP_RETENTION_DAYS phải là số nguyên"
fi

mkdir -p "$BACKUP_DIR"

if command -v sha256sum >/dev/null 2>&1; then
  sha256() { sha256sum "$1" | awk '{print $1}'; }
else
  sha256() { shasum -a 256 "$1" | awk '{print $1}'; }
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASENAME="xnk-${PGDATABASE}-${STAMP}"
FINAL="$BACKUP_DIR/$BASENAME.dump"
TMP="$FINAL.partial"

cleanup_partial() { rm -f "$TMP"; }
trap cleanup_partial ERR INT TERM

log "Bắt đầu pg_dump cơ sở dữ liệu $PGDATABASE vào $FINAL"
pg_dump --format=custom --compress=9 --no-owner --no-privileges --file="$TMP"

# Kiểm tra nhanh: tệp đọc được và có mục lục. Không khôi phục ở đây; kịch bản restore-drill.sh làm việc đó.
pg_restore --list "$TMP" >/dev/null

mv "$TMP" "$FINAL"
printf '%s  %s\n' "$(sha256 "$FINAL")" "$(basename "$FINAL")" > "$FINAL.sha256"
log "Đã ghi $(basename "$FINAL") ($(wc -c < "$FINAL") byte) và checksum"

if [[ -n "${WAL_ARCHIVE_DIR:-}" ]]; then
  if [[ -d "$WAL_ARCHIVE_DIR" ]]; then
    mkdir -p "$BACKUP_DIR/wal"
    # cp -n: không ghi đè đoạn WAL đã sao; đoạn WAL là bất biến.
    cp -n "$WAL_ARCHIVE_DIR"/* "$BACKUP_DIR/wal/" 2>/dev/null || true
    log "Đã đồng bộ WAL từ $WAL_ARCHIVE_DIR sang $BACKUP_DIR/wal"
  else
    log "CẢNH BÁO: WAL_ARCHIVE_DIR không tồn tại, bỏ qua đồng bộ WAL"
  fi
fi

# Xóa bản sao lưu cũ hơn số ngày giữ (chỉ tệp do kịch bản này tạo).
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'xnk-*.dump' -o -name 'xnk-*.dump.sha256' \) \
  -mtime "+$RETENTION_DAYS" -print -delete | sed 's/^/Đã xóa bản cũ: /' >&2 || true

log "Hoàn tất sao lưu"
