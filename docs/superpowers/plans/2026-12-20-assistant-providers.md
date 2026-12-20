# Nhà cung cấp model cho Trợ lý XNK (Claude + Gemini, chọn trên màn hình) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** Thêm client Gemini bên cạnh Claude. Nhà cung cấp nào có khóa API (biến môi trường) thì khả dụng; người dùng chọn nhà cung cấp trên màn hình `/tro-ly`.

**Architecture:** `ModelClient` trở thành một nhà cung cấp có `id/label/modelName/configured`. `ModelClientRegistry` liệt kê và chọn client theo yêu cầu. `GET /assistant/providers` trả danh sách cho giao diện; `POST /assistant/chat` nhận thêm `provider` tùy chọn. Toàn bộ vòng lặp tool-use, công cụ, audit dùng chung.

**Tech Stack:** như tính năng trợ lý hiện có (Spring `RestClient`, không thêm dependency; Angular signals).

**Spec gốc:** `docs/superpowers/specs/2026-12-20-ai-agent-design.md` (tính năng trợ lý, đã commit `68bd0aa`).

## Quyết định của controller (ràng buộc)
- "Khi có key nào sẽ dùng của con đó" = nhà cung cấp **khả dụng** khi khóa API tương ứng khác rỗng. Không có khóa nào → 503 như cũ. Mặc định (không gửi `provider`): `xnk.assistant.default-provider` nếu khả dụng, ngược lại nhà cung cấp khả dụng đầu tiên theo thứ tự `claude`, `gemini`. Gửi `provider` không tồn tại hoặc chưa có khóa → 400 (ApiException BAD_REQUEST), không 503.
- Biến môi trường mới: `GEMINI_API_KEY` (mặc định rỗng), `GEMINI_MODEL` (mặc định `gemini-3.6-flash`, người dùng tự kiểm tra model còn dùng được/có gói miễn phí trong AI Studio), `ASSISTANT_DEFAULT_PROVIDER` (mặc định rỗng = tự chọn). Không ghi khóa vào yml/log/audit; `AssistantProperties.toString` che cả hai khóa.
- Gemini REST: `POST {baseUrl}/v1beta/models/{model}:generateContent`, header `x-goog-api-key`, `baseUrl` mặc định `https://generativelanguage.googleapis.com`. Gemini 3.x **bắt buộc** gửi lại nguyên `thoughtSignature` ở đúng part `functionCall` đã nhận (kể cả nhiều bước tuần tự), và `functionResponse` phải có `name` khớp và `id` khớp với `functionCall` (nếu model trả `id`). Đã tra tài liệu `ai.google.dev/gemini-api/docs` (Context7 `/websites/ai_google_dev_gemini-api`); implementer phải tra lại các chi tiết còn lại (`parametersJsonSchema` hay `parameters`, `systemInstruction`, `generationConfig`, `finishReason`) trước khi viết code và ghi kết quả vào Javadoc.
- Kiểu dữ liệu chung: `ModelTypes.ToolUse` thêm thành phần `String providerData` (chuỗi JSON không trong suốt, null được), giữ constructor 3 tham số cũ để test hiện có không vỡ. Gemini lưu `thoughtSignature` (và cờ có/không có `id`) vào đó; Claude để null.
- Phản hồi chat thêm `provider` (id nhà cung cấp đã trả lời). Audit ghi thêm `provider` và `model`.
- Giao diện: ô chọn nhà cung cấp; mục chưa có khóa hiện mờ, không chọn được, nhãn "(chưa có khóa)"; lựa chọn nhớ trong `localStorage` khóa `xnk.assistant.provider` nếu còn khả dụng; mặc định lấy từ server.
- KHÔNG commit/push (CLAUDE.md). KHÔNG đọc/sửa `.env*`. KHÔNG thêm dependency. KHÔNG đụng các test đang fail sẵn (`PlatformContractConformanceIT`, `xnk-i18n.spec.ts:35`). Maven chạy với `-Dspring-boot.repackage.skip=true`.

## Global Constraints
- Controller mỏng, DTO là `record`, constructor injection, lỗi qua `ApiException`/`ErrorCode`.
- Khóa API chỉ ở header; không vào log, audit, thông báo lỗi, `toString`. Log lỗi nhà cung cấp chỉ ghi mã HTTP (không ghi body).
- Đổi API thì cập nhật OpenAPI `specs/001-xnk-trade-management/contracts/openapi/platform-service.yaml` và sinh lại api-client (`cd frontend && npm run generate:api-client`; chỉ giữ phần thay đổi liên quan).
- Chuỗi giao diện qua i18n; `node scripts/check-i18n.mjs` phải đạt.

## Review Focus
- Gemini: `thoughtSignature` được gửi lại đúng part và đúng thứ tự qua nhiều vòng công cụ; gọi song song nhiều công cụ trong một lượt trả đúng một `functionResponse` cho mỗi `functionCall`.
- Model Gemini không trả `id` cho functionCall (model cũ): vẫn chạy, không gửi `id` thừa.
- `finishReason` khác STOP/MAX_TOKENS (SAFETY, v.v.) hoặc `candidates` rỗng: không văng 500, trả `StopReason.OTHER`/lỗi DEPENDENCY_UNAVAILABLE có thông báo cố định.
- Chọn nhà cung cấp chưa có khóa hoặc không tồn tại: 400, không 503, không gọi mạng.
- Khóa Gemini không xuất hiện ở log, audit, `toString`, thông báo lỗi.

---

### Task 1: Client Gemini, registry, cấu hình

**Files:**
- Modify: `backend/platform-service/src/main/java/vn/xnk/platform/assistant/{ModelClient,ModelTypes,AnthropicModelClient,AssistantProperties}.java`, `backend/platform-service/src/main/resources/application.yml`
- Create: `.../assistant/GeminiModelClient.java`, `.../assistant/ModelClientRegistry.java`
- Test: `.../assistant/GeminiModelClientTest.java`, `.../assistant/ModelClientRegistryTest.java`; cập nhật `AnthropicModelClientTest`, `AssistantPropertiesTest` và mọi test/fake implement `ModelClient`.

**Interfaces:**
- Produces:
  - `ModelClient` thêm `String id()`, `String label()`, `String modelName()`, `boolean configured()` (Claude: `claude`/`Claude`; Gemini: `gemini`/`Gemini`). `complete(...)` giữ nguyên chữ ký; khi chưa cấu hình vẫn ném `ApiException(DEPENDENCY_UNAVAILABLE)`.
  - `ModelTypes.ToolUse(String id, String name, JsonNode input, String providerData)` + constructor 3 tham số (providerData=null).
  - `AssistantProperties` thêm: `geminiApiKey`, `@DefaultValue("gemini-3.6-flash") geminiModel`, `@DefaultValue("https://generativelanguage.googleapis.com") geminiBaseUrl`, `defaultProvider` (rỗng mặc định). `toString` che cả hai khóa.
  - `record ProviderInfo(String id, String label, String model, boolean available)`.
  - `ModelClientRegistry(List<ModelClient> clients, AssistantProperties props)`: `List<ProviderInfo> providers()` (thứ tự cố định `claude`, `gemini`, rồi các id khác theo tên), `String defaultProviderId()` (null nếu không khả dụng cái nào), `ModelClient resolve(String requested)` (null/rỗng → mặc định; không có nhà cung cấp khả dụng → `ApiException(DEPENDENCY_UNAVAILABLE)`; id lạ hoặc chưa cấu hình → `ApiException(BAD_REQUEST)`).
  - `application.yml` khối `xnk.assistant`: `gemini-api-key: ${GEMINI_API_KEY:}`, `gemini-model: ${GEMINI_MODEL:gemini-3.6-flash}`, `default-provider: ${ASSISTANT_DEFAULT_PROVIDER:}`.

- [ ] **Step 1: Tra tài liệu Gemini** (Context7 `/websites/ai_google_dev_gemini-api` hoặc `ai.google.dev/gemini-api/docs`): body `generateContent`, `systemInstruction`, `tools[].functionDeclarations` với `parametersJsonSchema` (nếu hỗ trợ `additionalProperties:false` của schema hiện có; nếu không thì chuyển đổi schema), `generationConfig`, cấu trúc `candidates[].content.parts[]`, `finishReason`, `thoughtSignature`, `functionCall.id`. Ghi kết luận vào Javadoc `GeminiModelClient`.
- [ ] **Step 2: Viết test thất bại** `GeminiModelClientTest` (`MockRestServiceServer`): (a) request tới đúng URL/header `x-goog-api-key`, body có `systemInstruction`, `contents`, `tools`; (b) phản hồi có `functionCall` + `thoughtSignature` → `ModelReply(TOOL_USE, [ToolUse(id, name, input, providerData chứa signature)])`; (c) lượt sau, lịch sử có ToolUse (providerData) + ToolResult → body gửi lại part `functionCall` kèm đúng `thoughtSignature` và một `functionResponse{name,id,response}` đúng tên; (d) nhiều functionCall song song → đúng số functionResponse; (e) model không trả `id` → id tổng hợp, `functionResponse` không có `id`; (f) text-only `STOP` → END_TURN; `MAX_TOKENS`; `SAFETY`/candidates rỗng → OTHER hoặc ApiException cố định; (g) khóa rỗng → ApiException DEPENDENCY_UNAVAILABLE không gọi mạng; (h) HTTP 4xx/5xx → ApiException, thông báo và log không chứa khóa. `ModelClientRegistryTest`: các ca resolve/default/providers ở trên (dùng client giả).
- [ ] **Step 3: Chạy → FAIL:** `cd backend && ./mvnw -pl platform-service test -Dtest='GeminiModelClientTest,ModelClientRegistryTest' -Dspring-boot.repackage.skip=true`
- [ ] **Step 4: Cài đặt** các thay đổi trên; `AnthropicModelClient` implement các hàm mới. Cập nhật mọi chỗ khác implement/giả `ModelClient` cho biên dịch được.
- [ ] **Step 5: Chạy lại → PASS**, cộng toàn bộ test gói assistant: `-Dtest='*Assistant*Test,*ModelClient*Test,ToolWiringTest,DownstreamClientTest,ToolRegistryTest'`.

### Task 2: Endpoint, audit, OpenAPI, tài liệu

**Files:**
- Modify: `.../assistant/{AssistantService,AssistantAudit,AssistantController,AssistantTypes}.java`, `specs/001-xnk-trade-management/contracts/openapi/platform-service.yaml`, `README.md`, `docs/runbook.md`
- Test: `AssistantServiceTest`, `AssistantControllerIT`, `AssistantControllerUnconfiguredIT` (cập nhật), thêm ca mới.

**Interfaces:**
- Consumes: `ModelClientRegistry` (Task 1).
- Produces:
  - `GET /api/platform/v1/assistant/providers` (operationId `assistantProviders`, `report:view`, realm nội bộ) → `{ "providers": [{ "id","label","model","available" }], "defaultProvider": string|null }`.
  - `POST /assistant/chat` body thêm `provider` (string, tùy chọn); response thêm `provider` (id đã trả lời).
  - `AssistantService.chat(AccessContext ctx, String bearerToken, List<ChatMessage> history, String provider) -> ChatAnswer(String reply, List<ToolCallTrace> toolCalls, String provider)`; chọn client bằng `ModelClientRegistry.resolve(provider)` **sau** `validate(history)` và **trước** vòng lặp; lỗi chọn nhà cung cấp (400/503) xảy ra trước khi gọi mạng và không ghi audit.
  - Audit `after` thêm `provider` và `model`.

- [ ] **Step 1: Test thất bại.** IT: `GET /providers` (401 không token, 403 đối tác, 200 có danh sách; với cấu hình chỉ có khóa Claude → gemini `available=false`); chat `provider=gemini` khi chưa có khóa Gemini → 400; chat không `provider` dùng mặc định; không khóa nào → 503 (`AssistantControllerUnconfiguredIT`); bản ghi outbox audit có `provider` và `model`, không có khóa. Unit `AssistantServiceTest`: chọn đúng client theo `provider`, audit nhận provider/model, 400 provider sai không gọi model và không audit.
- [ ] **Step 2: Chạy → FAIL:** `./mvnw -pl platform-service verify -Dspring-boot.repackage.skip=true -Dit.test='AssistantControllerIT,AssistantControllerUnconfiguredIT'`
- [ ] **Step 3: Cài đặt** service/controller/OpenAPI; cập nhật README (biến môi trường mới, chọn nhà cung cấp) và runbook (đặt `GEMINI_API_KEY`, ý nghĩa 400 khi chọn nhà cung cấp chưa có khóa, 429 của Gemini gói miễn phí hiển thị là 503 vì lỗi nhà cung cấp được che).
- [ ] **Step 4: Chạy PASS:** `./mvnw -pl platform-service verify -Dspring-boot.repackage.skip=true -Dit.test='AssistantControllerIT,AssistantControllerUnconfiguredIT,PlatformAuthorizationMatrixIT'` (`PlatformAuthorizationMatrixIT` phải có ca cho `GET /assistant/providers`) và test đơn vị gói assistant.

### Task 3: Giao diện chọn nhà cung cấp

**Files:**
- Modify: `frontend/projects/fe-noibo/src/app/platform/{platform.api,generated-platform.api,fixture-platform.api}.ts`, `frontend/projects/fe-noibo/src/app/assistant/{assistant.component.ts,assistant.logic.ts,assistant.logic.unit.spec.ts}`, `frontend/projects/shared-ui/src/lib/i18n/messages.screens.en.ts`; api-client sinh lại.

**Interfaces:**
- Consumes: `assistantProviders`, `assistantChat` (có `provider`) của Task 2 qua api-client.
- Produces: `PlatformApi.assistantProviders(): Observable<AssistantProviders>`; `PlatformApi.assistantChat(messages, provider?)`; logic thuần `pickProvider(providers: ProviderInfo[], defaultProvider: string|null, saved: string|null): string|null` (ưu tiên `saved` nếu còn khả dụng, rồi `defaultProvider`, rồi nhà cung cấp khả dụng đầu tiên, ngược lại null).

- [ ] **Step 1: Test thất bại** `assistant.logic.unit.spec.ts` cho `pickProvider` (saved còn khả dụng; saved không khả dụng → default; default null → cái khả dụng đầu; không cái nào khả dụng → null; danh sách rỗng → null).
- [ ] **Step 2: Chạy → FAIL:** `cd frontend && npm run test:unit -- assistant`
- [ ] **Step 3: Sinh lại api-client, cài đặt** API (generated + fixture trả hai nhà cung cấp, một cái `available=false`), `pickProvider`, ô chọn trong component (mục không khả dụng bị vô hiệu hóa, nhãn "(chưa có khóa)"; không có nhà cung cấp nào khả dụng → báo "Chưa cấu hình khóa API cho trợ lý" và vô hiệu hóa gửi), lưu/đọc `localStorage` `xnk.assistant.provider`, hiển thị nhà cung cấp đã trả lời dưới mỗi câu trả lời. Chuỗi mới vào dictionary EN và `check-i18n.mjs`.
- [ ] **Step 4: Chạy PASS:** `npm run test:unit -- assistant`, `node scripts/check-i18n.mjs`, `npx ng build fe-noibo`.
