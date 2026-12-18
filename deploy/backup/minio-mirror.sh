#!/usr/bin/env bash
# Sao chép định kỳ bucket MinIO (chứng từ và báo cáo) sang MinIO/kho thứ hai (research.md R31, FR-038).
#
# Dùng MinIO Client (mc). Chỉ GHI THÊM hoặc ghi đè bản đã đổi; KHÔNG xóa gì ở đích (không dùng --remove).
#
# Biến môi trường (KHÔNG ghi khóa vào script). Khóa không được chứa ký tự @ : / (hoặc phải mã hóa URL):
#   MINIO_SRC_ENDPOINT      ví dụ http://localhost:9000
#   MINIO_SRC_ACCESS_KEY, MINIO_SRC_SECRET_KEY
#   MINIO_DST_ENDPOINT      ví dụ https://backup.example.internal:9000 (CHANGE_ME)
#   MINIO_DST_ACCESS_KEY, MINIO_DST_SECRET_KEY
#   MINIO_BUCKETS          danh sách bucket cách nhau bằng dấu cách (mặc định: xnk-documents xnk-reports)

set -euo pipefail

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
die() { log "DỪNG: $*"; exit 1; }

command -v mc >/dev/null 2>&1 || die "Thiếu mc (MinIO Client) trong PATH"

: "${MINIO_SRC_ENDPOINT:?Đặt MINIO_SRC_ENDPOINT}"
: "${MINIO_SRC_ACCESS_KEY:?Đặt MINIO_SRC_ACCESS_KEY}"
: "${MINIO_SRC_SECRET_KEY:?Đặt MINIO_SRC_SECRET_KEY}"
: "${MINIO_DST_ENDPOINT:?Đặt MINIO_DST_ENDPOINT}"
: "${MINIO_DST_ACCESS_KEY:?Đặt MINIO_DST_ACCESS_KEY}"
: "${MINIO_DST_SECRET_KEY:?Đặt MINIO_DST_SECRET_KEY}"
MINIO_BUCKETS="${MINIO_BUCKETS:-xnk-documents xnk-reports}"

# mc đọc alias từ biến MC_HOST_<alias>, nên khóa không xuất hiện trên dòng lệnh (không lộ qua ps).
build_host() {
  local endpoint="$1" access="$2" secret="$3"
  local scheme="${endpoint%%://*}" rest="${endpoint#*://}"
  [[ "$scheme" == "http" || "$scheme" == "https" ]] || die "Endpoint phải bắt đầu bằng http:// hoặc https://"
  printf '%s://%s:%s@%s' "$scheme" "$access" "$secret" "$rest"
}

# Gán riêng rồi mới export: lỗi trong build_host sẽ dừng kịch bản nhờ set -e.
MC_HOST_src="$(build_host "$MINIO_SRC_ENDPOINT" "$MINIO_SRC_ACCESS_KEY" "$MINIO_SRC_SECRET_KEY")"
export MC_HOST_src
MC_HOST_dst="$(build_host "$MINIO_DST_ENDPOINT" "$MINIO_DST_ACCESS_KEY" "$MINIO_DST_SECRET_KEY")"
export MC_HOST_dst

for bucket in $MINIO_BUCKETS; do
  log "Đồng bộ bucket $bucket: src -> dst"
  # --overwrite: ghi đè đối tượng đã đổi. Không có --remove: đích không bao giờ bị xóa.
  mc mirror --overwrite "src/$bucket" "dst/$bucket" >&2
done

log "Hoàn tất đồng bộ MinIO"
