#!/usr/bin/env bash
# Chạy thử khôi phục (restore drill) vào một cơ sở dữ liệu TRỐNG (research.md R31, FR-038).
#
# Kịch bản chỉ ghi vào DRILL_DB (mặc định xnk_restore_drill). Từ chối chạy khi:
#   - DRILL_DB trùng với PGDATABASE (cơ sở dữ liệu đang dùng);
#   - DRILL_DB đã tồn tại và có bảng hoặc schema nghiệp vụ (đã có dữ liệu);
#   - không tìm thấy tệp sao lưu.
# Nếu DRILL_DB chưa tồn tại, kịch bản tạo mới và chỉ xóa lại chính DB đó sau khi xong (trừ khi KEEP_DRILL_DB=1).
#
# Biến môi trường (KHÔNG ghi mật khẩu vào script):
#   PGHOST, PGPORT, PGUSER, PGPASSWORD (libpq đọc trực tiếp)
#   PGDATABASE          DB đang dùng; chỉ dùng để so sánh, không bao giờ bị ghi
#   DRILL_DB            DB đích khôi phục (mặc định xnk_restore_drill)
#   DUMP_FILE           tệp .dump cụ thể; nếu trống, lấy tệp mới nhất trong BACKUP_DIR
#   BACKUP_DIR          (mặc định deploy/backup/out)
#   KEEP_DRILL_DB       1 để giữ DB sau khi chạy (mặc định 0)
#   RTO_BUDGET_SECONDS  ngân sách thời gian khôi phục để so sánh (mặc định 14400 = 4 giờ, đề xuất ban đầu)

set -euo pipefail

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() { log "DỪNG: $*"; exit 1; }

for tool in psql pg_restore; do
  command -v "$tool" >/dev/null 2>&1 || die "Thiếu $tool trong PATH"
done

PGDATABASE="${PGDATABASE:-xnk}"
DRILL_DB="${DRILL_DB:-xnk_restore_drill}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$SCRIPT_DIR/out}"
KEEP_DRILL_DB="${KEEP_DRILL_DB:-0}"
RTO_BUDGET_SECONDS="${RTO_BUDGET_SECONDS:-14400}"

# Chặn tên DB đang dùng trước mọi thao tác.
if [[ "$DRILL_DB" == "$PGDATABASE" ]]; then
  die "DRILL_DB ($DRILL_DB) trùng với PGDATABASE. Từ chối ghi vào cơ sở dữ liệu đang dùng."
fi
if [[ ! "$DRILL_DB" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]]; then
  die "DRILL_DB chỉ được chứa chữ, số và gạch dưới"
fi
case "$DRILL_DB" in
  postgres|template0|template1) die "DRILL_DB không được là DB hệ thống" ;;
esac

# Chọn tệp sao lưu.
if [[ -z "${DUMP_FILE:-}" ]]; then
  DUMP_FILE="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'xnk-*.dump' -printf '%T@ %p\n' 2>/dev/null \
    | sort -n | tail -n 1 | cut -d' ' -f2-)"
fi
[[ -n "${DUMP_FILE:-}" && -f "$DUMP_FILE" ]] || die "Không tìm thấy tệp .dump (đặt DUMP_FILE hoặc chạy pg-backup.sh trước)"

# Kiểm tra checksum nếu có.
if [[ -f "$DUMP_FILE.sha256" ]]; then
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$(dirname "$DUMP_FILE")" && sha256sum -c --status "$(basename "$DUMP_FILE.sha256")") \
      || die "Checksum của $DUMP_FILE không khớp"
  fi
  log "Checksum khớp: $(basename "$DUMP_FILE")"
else
  log "CẢNH BÁO: không có $DUMP_FILE.sha256, bỏ qua kiểm tra checksum"
fi

# Đếm đối tượng người dùng trong DB (bảng, view, sequence, schema không hệ thống).
# Trả về số nguyên; DB không tồn tại thì trả về lỗi và được xử lý ở dưới.
count_user_objects() {
  psql -X -At -v ON_ERROR_STOP=1 -d "$1" -c "
    SELECT (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname NOT IN ('pg_catalog','information_schema','pg_toast')
               AND n.nspname NOT LIKE 'pg_temp%' AND n.nspname NOT LIKE 'pg_toast_temp%')
         + (SELECT count(*) FROM pg_namespace
             WHERE nspname NOT IN ('pg_catalog','information_schema','public','pg_toast')
               AND nspname NOT LIKE 'pg_%');"
}

db_exists() {
  # $1 đã được kiểm tra bằng regex ở trên, chỉ gồm chữ, số, gạch dưới nên an toàn khi nội suy.
  [[ "$(psql -X -At -v ON_ERROR_STOP=1 -d postgres -c "SELECT count(*) FROM pg_database WHERE datname = '$1';")" == "1" ]]
}

CREATED_DB=0
if db_exists "$DRILL_DB"; then
  objects="$(count_user_objects "$DRILL_DB")"
  if [[ "$objects" != "0" ]]; then
    die "DB $DRILL_DB đã có $objects đối tượng người dùng (có dữ liệu). Từ chối khôi phục đè. Chọn DRILL_DB khác hoặc xóa DB đó bằng tay."
  fi
  log "DB $DRILL_DB đã tồn tại và trống, dùng lại"
else
  log "Tạo DB trống $DRILL_DB"
  psql -X -v ON_ERROR_STOP=1 -d postgres -c "CREATE DATABASE \"$DRILL_DB\";" >/dev/null
  CREATED_DB=1
fi

cleanup() {
  if [[ "$CREATED_DB" == "1" && "$KEEP_DRILL_DB" != "1" ]]; then
    psql -X -q -d postgres -c "DROP DATABASE IF EXISTS \"$DRILL_DB\";" >/dev/null 2>&1 \
      && log "Đã xóa DB thử $DRILL_DB" || log "CẢNH BÁO: không xóa được DB thử $DRILL_DB"
  fi
}
trap cleanup EXIT

START="$(date +%s)"
log "Khôi phục $(basename "$DUMP_FILE") vào $DRILL_DB"
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$DRILL_DB" "$DUMP_FILE"
ELAPSED=$(( $(date +%s) - START ))

# Kiểm tra: số bảng trong mục lục tệp phải bằng số bảng sau khi khôi phục.
# Mục lục: cột 4 là loại đối tượng; "TABLE DATA" (dữ liệu) không được tính.
expected_tables="$(pg_restore --list "$DUMP_FILE" | awk '$4 == "TABLE" && $5 != "DATA"' | wc -l | tr -d ' ')"
restored_tables="$(psql -X -At -v ON_ERROR_STOP=1 -d "$DRILL_DB" -c "
  SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema');")"
log "Bảng trong tệp: $expected_tables; bảng sau khôi phục: $restored_tables"
[[ "$restored_tables" -gt 0 ]] || die "Không có bảng nào sau khi khôi phục"
[[ "$expected_tables" == "$restored_tables" ]] || die "Số bảng không khớp với mục lục tệp"

# Kiểm tra từng schema nghiệp vụ có mặt.
for schema in master trade logistics finance platform; do
  present="$(psql -X -At -v ON_ERROR_STOP=1 -d "$DRILL_DB" -c \
    "SELECT count(*) FROM pg_namespace WHERE nspname = '$schema';")"
  [[ "$present" == "1" ]] || die "Thiếu schema $schema sau khôi phục"
done

if (( ELAPSED > RTO_BUDGET_SECONDS )); then
  log "CẢNH BÁO: khôi phục mất ${ELAPSED}s, vượt ngân sách RTO ${RTO_BUDGET_SECONDS}s"
else
  log "Thời gian khôi phục ${ELAPSED}s, trong ngân sách RTO ${RTO_BUDGET_SECONDS}s"
fi

log "Chạy thử khôi phục THÀNH CÔNG"
