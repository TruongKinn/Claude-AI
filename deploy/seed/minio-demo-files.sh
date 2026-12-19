#!/bin/bash
# Nạp tệp PDF mẫu cho chứng từ demo vào bucket xnk-documents (S3 tương thích: MinIO/RustFS).
# Dùng: bash deploy/seed/minio-demo-files.sh   (cần stack đã chạy; đọc khóa từ deploy/.env, không ghi bí mật ra file)
cd "$(dirname "$0")/.."
envget() { grep -E "^$1=" .env | head -1 | cut -d= -f2-; }
EP="http://localhost:$(envget MINIO_API_PORT)"; [ "$EP" = "http://localhost:" ] && EP=http://localhost:9000
BUCKET=xnk-documents
AUTH=(--aws-sigv4 "aws:amz:us-east-1:s3" --user "$(envget MINIO_ROOT_USER):$(envget MINIO_ROOT_PASSWORD)")
PDF=$(mktemp)
printf '%%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 18 Tf 20 70 Td (XNK demo document) Tj ET\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R/Size 6>>\n%%%%EOF\n' > "$PDF"
curl -s -o /dev/null -w "bucket: %{http_code}\n" -X PUT "${AUTH[@]}" "$EP/$BUCKET"
for k in demo/CT-DEMO-0001/v1/invoice.pdf demo/CT-DEMO-0002/v1/packing.pdf demo/CT-DEMO-0003/v1/bl.pdf demo/CT-DEMO-0004/v1/co.pdf demo/CT-DEMO-0005/v1/invoice.pdf; do
  curl -s -o /dev/null -w "$k: %{http_code}\n" -X PUT -H "Content-Type: application/pdf" --data-binary @"$PDF" "${AUTH[@]}" "$EP/$BUCKET/$k"
done
rm -f "$PDF"
