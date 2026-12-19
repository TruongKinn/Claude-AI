// Proxy dev: /api/* -> các service localhost. Trình duyệt gửi Origin http://localhost:4200 cho POST/PUT/DELETE,
// nhưng backend chỉ cho phép origin của gateway (https://noibo.localhost) nên trả 403 "Invalid CORS request".
// Đặt Origin bằng chính địa chỉ đích để backend coi là request cùng origin (không qua kiểm tra CORS).
const route = (port, extra = {}) => ({
  target: `http://localhost:${port}`,
  secure: false,
  changeOrigin: true,
  headers: { Origin: `http://localhost:${port}` },
  ...extra,
});

export default {
  '/api/master': route(8081),
  '/api/trade': route(8082),
  '/api/logistics': route(8083),
  '/api/finance': route(8084),
  // WebSocket giữ Origin của trình duyệt: platform kiểm tra qua xnk.websocket.allowed-origins.
  '/api/platform': route(8085, { ws: true, headers: {} }),
};
