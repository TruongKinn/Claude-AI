# xnk-mcp (giai đoạn 1: chỉ đọc)

MCP server (stdio) để Claude gọi API XNK đang chạy trên máy test local. Chỉ có tool GET, không có thao tác ghi.

## Tool
| Tool | Service | Endpoint |
|------|---------|----------|
| `search_contracts`, `get_contract` | trade (8082) | `/api/trade/v1/contracts` |
| `search_orders`, `get_order` | trade (8082) | `/api/trade/v1/orders` |
| `search_shipments`, `get_shipment` | logistics (8083) | `/api/logistics/v1/shipments` |
| `get_account_summary` | finance (8084) | `/api/finance/v1/account-items/summary` |
| `lookup_exchange_rate` | finance (8084) | `/api/finance/v1/exchange-rates/lookup` |

Tool danh sách trả tối đa 20 bản ghi, khớp với trợ lý AI của hệ thống.

## Cấu hình
| Biến môi trường | Bắt buộc | Mặc định |
|-----------------|----------|----------|
| `XNK_BEARER_TOKEN` | Có | (không có) |
| `XNK_TRADE_URL` | Không | `http://localhost:8082` |
| `XNK_LOGISTICS_URL` | Không | `http://localhost:8083` |
| `XNK_FINANCE_URL` | Không | `http://localhost:8084` |
| `XNK_MASTER_URL` | Không | `http://localhost:8081` |
| `XNK_TIMEOUT_MS` | Không | `10000` |

Token là JWT của người dùng nội bộ (realm `xnk-internal`). Không ghi token vào repo.

## Chạy
```bash
cd tools/xnk-mcp
npm install
npm run build
npm test
```

Thêm vào cấu hình MCP của Claude Code (ví dụ `.mcp.json`):
```json
{
  "mcpServers": {
    "xnk": {
      "command": "node",
      "args": ["/đường/dẫn/tới/tools/xnk-mcp/dist/index.js"],
      "env": { "XNK_BEARER_TOKEN": "<JWT của bạn>" }
    }
  }
}
```

## Lỗi thường gặp
- `ECONNREFUSED`: service chưa chạy hoặc sai cổng. Khởi động stack bằng `xnk-menu.bat` hoặc `docker compose`.
- `HTTP 401`: token hết hạn. Lấy token mới từ Keycloak.
- `HTTP 403`: tài khoản không đủ quyền hoặc ngoài phạm vi chi nhánh.
