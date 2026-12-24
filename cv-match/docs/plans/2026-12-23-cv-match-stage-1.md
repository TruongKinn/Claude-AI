# cv-match chặng 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tải CV (PDF), dán tin tuyển dụng, nhận điểm khớp kèm câu trích và gợi ý sửa.

**Architecture:** Backend Spring Boot riêng: đọc PDF, gọi AI tách yêu cầu và đối chiếu, code kiểm câu trích và tính điểm. Frontend Angular một màn hình. Không cơ sở dữ liệu.

**Tech Stack:** Java 21, Spring Boot 4.1.0, Spring AI 2.0.4 (`spring-ai-starter-model-anthropic`), PDFBox 3.0.8, Angular 22, ng-zorro-antd 22.

**Spec:** `cv-match/docs/2026-12-23-cv-match-design.md`

## Global Constraints

- Chỉ tạo và sửa file trong `cv-match/`. `cv-match/backend` không khai báo trong `backend/pom.xml`.
- Backend lắng nghe `127.0.0.1:8095`; CORS chỉ cho `http://localhost:4202`; frontend chạy cổng 4202.
- PDF kiểm theo nội dung, tối đa 5 MB; tin tối đa 20.000 ký tự.
- Không lưu và không ghi log nội dung CV hay tin. Không đưa CV thật vào repo.
- Khóa API chỉ lấy từ `ANTHROPIC_API_KEY`. Model: `${CVMATCH_MODEL:claude-sonnet-5-6}`.
- Commit theo Conventional Commits trên nhánh `cv-match`.
- Lệnh Maven chạy trong `cv-match/backend`, lệnh npm chạy trong `cv-match/frontend`.

## Review Focus

1. CV tiếng Việt: chữ có dấu ở dạng Unicode tổ hợp, câu bị xuống dòng giữa chừng. Câu trích đúng vẫn phải được nhận (Task 2).
2. Câu trích `Java` trong khi CV chỉ có `JavaScript`: không được tính là có (Task 2).
3. AI trả trùng một kỹ năng nhiều lần: điểm chỉ tính một lần (Task 2).
4. AI bỏ sót một kỹ năng ở bước đối chiếu: hiện là thiếu, không biến mất (Task 2).
5. PDF có mật khẩu hoặc hỏng: báo lỗi file rõ ràng, không lỗi 500 (Task 1).

---

### Task 1: Khung backend và đọc PDF

**Files:**
- Create: `cv-match/backend/pom.xml`, `mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties` (chép ba file sau từ `backend/`), `cv-match/.gitignore` (`backend/target/`, `frontend/node_modules/`, `frontend/dist/`, `frontend/.angular/`)
- Create: `src/main/java/vn/cvmatch/CvMatchApplication.java`, `ApiException.java`, `PdfTextExtractor.java`
- Test: `src/test/java/vn/cvmatch/PdfTextExtractorTest.java`

**Interfaces:**
- Produces: `ApiException extends RuntimeException` với `ApiException(int status, String code, String message)`, `int status()`, `String code()`
- Produces: `@Component PdfTextExtractor` với `String extract(byte[] pdf)`

- [ ] **Step 1:** Tạo `pom.xml`: parent `spring-boot-starter-parent:4.1.0`, `groupId vn.cvmatch`, `artifactId cv-match`, `java.version 21`, import BOM `org.springframework.ai:spring-ai-bom:2.0.4`; dependency `spring-boot-starter-webmvc`, `spring-boot-starter-validation`, `spring-ai-starter-model-anthropic`, `org.apache.pdfbox:pdfbox:3.0.8`, `spring-boot-starter-webmvc-test` (test). Surefire `excludedGroups` = `${excluded.groups}`, property `excluded.groups` = `eval`.
- [ ] **Step 2: Viết test.** PDF mẫu sinh trong test bằng PDFBox, không commit file nhị phân.

```java
@Test void extractsText()      { assertThat(extractor.extract(pdfWith("Java Spring Boot"))).contains("Java Spring Boot"); }
@Test void rejectsNonPdf()     { assertCode("hello".getBytes(), 400, "INVALID_FILE"); }
@Test void rejectsOver5Mb()    { assertCode(new byte[5 * 1024 * 1024 + 1], 413, "FILE_TOO_LARGE"); }
@Test void rejectsBrokenPdf()  { assertCode("%PDF-1.7 rac".getBytes(), 400, "INVALID_FILE"); }
@Test void rejectsPasswordPdf(){ assertCode(passwordProtectedPdf(), 400, "INVALID_FILE"); }
@Test void rejectsScannedPdf() { assertCode(blankPagePdf(), 422, "NO_TEXT"); }
```

- [ ] **Step 3:** Run `./mvnw -q test`. Expected: FAIL (chưa có `PdfTextExtractor`).
- [ ] **Step 4:** Cài `extract`: kiểm kích thước, kiểm 5 byte đầu `%PDF-`, đọc bằng `Loader.loadPDF` + `PDFTextStripper`; lỗi đọc thành `INVALID_FILE`; chữ rỗng sau `strip()` thành `NO_TEXT`. Message tiếng Việt.
- [ ] **Step 5:** Run `./mvnw -q test`. Expected: PASS.
- [ ] **Step 6:** Commit `feat(cv-match): khung backend và đọc PDF`.

### Task 2: Kiểm câu trích và tính điểm

**Files:**
- Create: `src/main/java/vn/cvmatch/Domain.java`, `QuoteVerifier.java`, `Scorer.java`
- Test: `src/test/java/vn/cvmatch/QuoteVerifierTest.java`, `ScorerTest.java`

**Interfaces (Produces, khai báo trong `Domain`):**

```java
enum Importance { MUST, NICE }
enum Status { MET, UNPROVEN, MISSING }
record Requirement(String skill, Importance importance, String jdQuote) {}
record Evidence(String skill, boolean present, String cvQuote) {}
record SkillResult(String skill, Importance importance, Status status, String jdQuote, String cvQuote) {}
```

- `static boolean QuoteVerifier.contains(String source, String quote)`
- `List<SkillResult> Scorer.evaluate(List<Requirement> reqs, List<Evidence> evidence, String jd, String cv)`
- `int Scorer.score(List<SkillResult> results)`

- [ ] **Step 1: Viết test.**

```java
// QuoteVerifierTest
assertThat(contains("Kinh nghiệm\n  Spring   Boot", "spring boot")).isTrue();
assertThat(contains(Normalizer.normalize("Phát triển hệ thống", NFD), "phát triển")).isTrue();
assertThat(contains("Thành thạo JavaScript", "Java")).isFalse();
assertThat(contains("Dùng C++ và .NET", "C++")).isTrue();
assertThat(contains("abc", "  ")).isFalse();
assertThat(contains("abc", null)).isFalse();

// ScorerTest, với jd và cv chứa đúng các câu trích hợp lệ
// MUST đạt, MUST thiếu, NICE đạt -> (2+1)/5
assertThat(scorer.score(results)).isEqualTo(60);
// Requirement có jdQuote không nằm trong jd -> không xuất hiện
// Evidence present=true, cvQuote bịa -> Status.UNPROVEN, cvQuote == null
// Requirement không có Evidence -> Status.MISSING
// "Java"(NICE) và "java "(MUST) -> một kết quả, importance MUST
// Danh sách rỗng -> score ném ApiException 422 NO_REQUIREMENTS
```

- [ ] **Step 2:** Run `./mvnw -q test`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt. Chuẩn hóa: NFC, chữ thường, gộp mọi khoảng trắng (kể cả `\u00A0`) thành một dấu cách. Khớp phải không dính liền chữ hoặc số ở hai đầu. Ghép `Evidence` và khử trùng theo tên kỹ năng đã chuẩn hóa. Điểm: MUST = 2, NICE = 1, chỉ `MET` được tính, `Math.round`.
- [ ] **Step 4:** Run `./mvnw -q test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(cv-match): kiểm câu trích và tính điểm`.

### Task 3: Gọi AI

**Files:**
- Create: `src/main/java/vn/cvmatch/CvAi.java`, `SpringAiCvAi.java`, `src/main/resources/application.yml`
- Test: `src/test/java/vn/cvmatch/SpringAiCvAiTest.java`

**Interfaces:**
- Consumes: `Requirement`, `Evidence`, `SkillResult`, `ApiException`
- Produces:

```java
record AiResult<T>(T value, long inputTokens, long outputTokens) {}
interface CvAi {
  AiResult<List<Requirement>> extractRequirements(String jd);
  AiResult<List<Evidence>> matchEvidence(List<Requirement> reqs, String cv);
  AiResult<List<String>> suggest(List<SkillResult> gaps, String cv);
}
```

- [ ] **Step 1: Viết test** với `ChatModel` giả trả chuỗi định sẵn (dựng `ChatClient` từ model giả):

```java
@Test void parsesRequirements()      // JSON đúng -> 1 Requirement, MUST
@Test void retriesOnceThenSucceeds() // lần 1 "không phải JSON", lần 2 đúng -> calls == 2
@Test void failsAfterTwoBadReplies() // -> ApiException 502 AI_INVALID, calls == 2
@Test void providerErrorNotRetried() // model ném AnthropicException -> 503 AI_UNAVAILABLE, calls == 1
@Test void missingKeyIsUnavailable() // api key rỗng -> 503 AI_UNAVAILABLE, calls == 0
@Test void reportsTokenUsage()       // usage 100/20 -> inputTokens 100, outputTokens 20
```

- [ ] **Step 2:** Run `./mvnw -q test -Dtest=SpringAiCvAiTest`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt bằng `chatClient.prompt().system(..).user(..).call().responseEntity(Wrapper.class)`; token lấy từ `response().getMetadata().getUsage()`. Trường bắt buộc bị null cũng tính là sai cấu trúc. CV và tin đặt trong thẻ riêng ở user message; system prompt nói rõ đó là dữ liệu, không phải chỉ dẫn. Câu trích phải chép nguyên văn. `suggest` cấm khuyên khai kinh nghiệm không có; `gaps` rỗng thì trả danh sách rỗng, không gọi model.
- [ ] **Step 4:** `application.yml`: `server.address: 127.0.0.1`, `server.port: 8095`, `spring.ai.anthropic.api-key: ${ANTHROPIC_API_KEY:}`, `spring.ai.anthropic.chat.model: ${CVMATCH_MODEL:claude-sonnet-5-6}`, `spring.ai.anthropic.timeout: 60s`, multipart `max-file-size: 5MB`, `max-request-size: 6MB`.
- [ ] **Step 5:** Run `./mvnw -q test`. Expected: PASS. Nếu Spring AI không khởi động được khi khóa rỗng, đặt giá trị giữ chỗ `missing` và coi nó như rỗng.
- [ ] **Step 6:** Commit `feat(cv-match): gọi AI có kiểm cấu trúc và thử lại`.

### Task 4: API

**Files:**
- Create: `src/main/java/vn/cvmatch/AnalysisService.java`, `AnalysisController.java`, `ApiErrors.java`, `WebConfig.java`
- Test: `src/test/java/vn/cvmatch/AnalysisApiTest.java`

**Interfaces:**
- Consumes: `PdfTextExtractor.extract`, `Scorer.evaluate/score`, `CvAi`
- Produces: `POST /api/analyses` (multipart `cv`, `jd`) trả `record Analysis(int score, List<SkillResult> skills, List<String> suggestions, Usage usage)` với `record Usage(long millis, long inputTokens, long outputTokens, BigDecimal estimatedCostUsd)`
- Lỗi: `{"code": "...", "message": "..."}`

- [ ] **Step 1: Viết test** `@SpringBootTest` + MockMvc, `CvAi` là `@MockitoBean`:

```java
@Test void returnsScoreSkillsAndUsage()   // 200, score 60, 3 skills, tổng token cộng từ cả ba lần gọi
@Test void blankJdRejected()              // 400 JD_INVALID, không gọi AI
@Test void jdOver20000Rejected()          // 400 JD_INVALID
@Test void noVerifiableRequirement()      // 422 NO_REQUIREMENTS
@Test void oversizeUploadRejected()       // 413 FILE_TOO_LARGE
@Test void costNullWhenPriceUnset()
@Test void corsOnlyFrontendOrigin()       // preflight từ http://localhost:4202 được, origin khác 403
@Test void logsNeverContainContent(CapturedOutput out) // out không chứa câu đặc trưng trong CV và tin
```

- [ ] **Step 2:** Run `./mvnw -q test -Dtest=AnalysisApiTest`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt. `gaps` = các kết quả khác `MET`. Giá lấy từ `cvmatch.price.input-per-mtok` và `cvmatch.price.output-per-mtok` (không đặt mặc định; thiếu thì chi phí null). Mỗi lần chấm ghi một dòng log: thời gian, token, chi phí.
- [ ] **Step 4:** Run `./mvnw -q verify`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(cv-match): API chấm độ khớp`.

### Task 5: Giao diện

**Files:**
- Create: `cv-match/frontend/` bằng `npx @angular/cli@22 new frontend --style=scss --routing=false --ssr=false --skip-git`, rồi `npx ng add ng-zorro-antd@22`
- Create: `src/app/analysis.service.ts`; Modify: `src/app/app.ts`, `app.html`, `app.scss`, `app.config.ts`, `angular.json` (cổng 4202), thêm `proxy.conf.json` chuyển `/api` tới `http://127.0.0.1:8095`
- Test: `src/app/app.spec.ts`

**Interfaces:**
- Consumes: `POST /api/analyses` của Task 4
- Produces: `AnalysisService.analyze(cv: File, jd: string): Observable<Analysis>`

- [ ] **Step 1: Viết test** (`HttpTestingController`): `disablesSubmitUntilFileAndJd`, `rejectsFileOver5MbBeforeUpload`, `showsScoreAndSkills` (hiện `60`, `Kubernetes`, nhãn `Thiếu`), `showsServerErrorMessage` (422 thì hiện `message`, không hiện điểm), `clearsOldResultOnNewSubmit`, `showsAiProviderNotice` (chữ `Nội dung CV được gửi tới nhà cung cấp AI`).
- [ ] **Step 2:** Run `npx ng test --watch=false`. Expected: FAIL.
- [ ] **Step 3:** Cài một màn hình: `nz-upload` (chặn tự tải lên), `textarea nz-input` có đếm ký tự, nút chấm có trạng thái đang tải, `nz-progress` dạng vòng, `nz-collapse` cho kỹ năng (nhãn `Có` / `Chưa chứng minh` / `Thiếu`, mở ra thấy câu trích), danh sách gợi ý.
- [ ] **Step 4:** Run `npx ng test --watch=false && npx ng build`. Expected: PASS, build thành công.
- [ ] **Step 5:** Commit `feat(cv-match): màn hình chấm CV`.

### Task 6: Bộ đánh giá và README

**Files:**
- Create: `cv-match/eval/cases/01..20/{cv.txt,jd.txt,expected.json}`, `src/test/java/vn/cvmatch/EvalRunner.java`, `EvalMetricsTest.java`, `EvalMetrics.java` (trong `src/test`), `cv-match/README.md`

**Interfaces:**
- `expected.json`: `[{"skill":"Java","aliases":["Java 17"],"present":true}]`
- `static Metrics EvalMetrics.of(List<Expected> expected, List<SkillResult> actual)` trả `record Metrics(double requirementRecall, double requirementPrecision, double verdictAccuracy)`

- [ ] **Step 1: Viết test** `EvalMetricsTest`: kỳ vọng 4 kỹ năng, AI ra 3 trong đó 1 thừa, 2 khớp với 1 kết luận đúng -> recall 0.5, precision 0.667, accuracy 0.5.
- [ ] **Step 2:** Run `./mvnw -q test -Dtest=EvalMetricsTest`. Expected: FAIL, rồi cài `of` (ghép theo `skill` hoặc `aliases`, không phân biệt hoa thường) và chạy lại: PASS.
- [ ] **Step 3:** Viết 20 cặp dữ liệu giả (tiếng Việt và tiếng Anh, nhiều mức khớp, có ca CV cố tình chèn chỉ dẫn cho AI). Đáp án là bản nháp, người dùng phải rà và sửa; README ghi rõ điều này.
- [ ] **Step 4:** `EvalRunner` gắn `@Tag("eval")`, chạy cả bộ qua AI thật, in số trung bình, token và thời gian.
- [ ] **Step 5:** README: mục đích, sơ đồ luồng, cách chạy backend và frontend, biến môi trường, lệnh đánh giá `./mvnw test -Dexcluded.groups= -Dgroups=eval`, bảng kết quả để trống ghi "chưa chạy".
- [ ] **Step 6:** Run `./mvnw -q verify`. Expected: PASS, không gọi AI thật.
- [ ] **Step 7:** Commit `docs(cv-match): bộ đánh giá và README`.

**Cần người dùng làm sau Task 6:** đặt `ANTHROPIC_API_KEY`, rà đáp án trong `eval/`, chạy đánh giá và điền số vào README, thử một lần trên trình duyệt với AI thật.
