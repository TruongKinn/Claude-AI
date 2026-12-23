# cv-match: kế hoạch toàn bộ

| Chặng | Kết quả | Kế hoạch | Trạng thái |
|---|---|---|---|
| 1 | Chấm độ khớp CV | `2026-12-23-cv-match-stage-1.md` (Task 1 đến 6) | Thiết kế đã duyệt |
| 2 | Kho tin tuyển dụng, hỏi đáp có trích dẫn | dưới đây (Task 7 đến 10) | **Đề xuất, chờ duyệt** |
| 3 | Mô hình tự huấn luyện phân loại câu trong tin | dưới đây (Task 11 đến 14) | **Đề xuất, chờ duyệt** |

Ước tính với 10 giờ mỗi tuần (giả định, chưa xác nhận): chặng 1 khoảng 3 tuần, chặng 2 khoảng 3 tuần, chặng 3 khoảng 4 tuần. Phần lâu nhất của chặng 3 là gắn nhãn dữ liệu.

Mỗi chặng chạy được và đưa vào hồ sơ được. Ràng buộc chung của chặng 1 áp dụng cho cả ba. Mỗi task viết test trước, chạy thấy lỗi, cài đặt, chạy qua, rồi commit.

---

## Chặng 2: kho tin và hỏi đáp

### Quyết định cần duyệt

- **Vì sao có kho tin:** một CV và một tin đủ ngắn để đưa thẳng cho model, không cần tìm kiếm theo nghĩa. PGVector chỉ có ích khi lưu nhiều tin, để hỏi "các tin backend tôi đã lưu hay đòi gì mà CV tôi thiếu?".
- **Lưu gì:** tin tuyển dụng được lưu; CV vẫn không lưu, gửi kèm mỗi câu hỏi.
- **Embedding chạy trên máy** bằng `spring-ai-starter-model-transformers` với `intfloat/multilingual-e5-small` (Anthropic không có model embedding). Lần chạy đầu phải tải model từ huggingface.co.
- **Phạm vi:** hỏi từng câu một, không lưu hội thoại.

### Task 7: PostgreSQL và lưu tin

**Files:** Create `cv-match/docker-compose.yml` (ảnh PGVector, cổng `127.0.0.1:5433`, mật khẩu từ `.env`), `cv-match/.env.example`, `db/migration/V1__job_posting.sql`, `JobPosting.java`, `JobRepository.java`, `JobController.java`. Test `JobApiTest.java` (Testcontainers).

**Interfaces (Produces):** `record JobPosting(UUID id, String title, String content, Instant createdAt)`; `POST /api/jobs` `{title, content}`, `GET /api/jobs`, `DELETE /api/jobs/{id}`.

**Test:** `savesAndListsJob`, `rejectsBlankOrOver20000` (400 `JD_INVALID`), `deleteRemovesJob`, `deleteUnknownIs404`, `sameContentTwiceReturnsExisting`.

### Task 8: Chia đoạn và tìm kiếm

**Files:** Create `Chunker.java`, `JobIndex.java`. Modify `JobController.java`, `application.yml`. Test `ChunkerTest.java`, `JobIndexTest.java` (embedding giả, PGVector thật).

**Interfaces (Produces):** `List<String> Chunker.split(String text)` (theo đoạn và gạch đầu dòng, tối đa 800 ký tự); `record Passage(String id, UUID jobId, String title, String text)`; `void JobIndex.add(JobPosting)`, `void remove(UUID)`, `List<Passage> search(String question, int topK)`.

**Test:** `chunksNeverExceed800`, `chunksLoseNoText`, `searchReturnsJobMetadata`, `removeDeletesAllChunks`, `e5PrefixesApplied` (`passage: ` khi lưu, `query: ` khi tìm, không lộ trong `Passage.text`).

**Kiểm trước khi cài:** đường dẫn file ONNX, tokenizer và số chiều của model (dự kiến 384) trên trang model.

### Task 9: Hỏi đáp có trích dẫn

**Files:** Create `AnswerAi.java`, `AskService.java`, `AskController.java`. Test `AskServiceTest.java`.

**Interfaces:** Consumes `JobIndex.search`, `QuoteVerifier.contains`, `PdfTextExtractor.extract`. Produces `POST /api/ask` (multipart `question`, `cv` tùy chọn) trả `record Answer(List<Claim> claims, boolean insufficient)`, `record Claim(String text, String passageId, String quote, String source)` với `source` là tên tin hoặc `CV`.

**Test:** `dropsClaimWithInventedQuote`, `dropsClaimCitingUnretrievedPassage`, `insufficientWhenNoClaimSurvives`, `emptyLibraryDoesNotCallAi`, `questionOver1000Rejected`, `passageInstructionsStayData`.

### Task 10: Giao diện và đánh giá chặng 2

**Files:** Modify frontend: menu `Chấm CV` / `Kho tin` / `Hỏi đáp`. Create `eval/questions.json` (15 câu, mỗi câu ghi đoạn đúng), `RetrievalEvalRunner.java`, cập nhật README.

**Test:** `listsAndDeletesJobs`, `showsClaimWithSourceQuote`, `showsInsufficientMessage`. Đánh giá báo recall@5 và tỷ lệ câu trả lời còn trích dẫn hợp lệ.

---

## Chặng 3: mô hình tự huấn luyện

### Quyết định cần duyệt

- **Bài toán:** phân loại từng câu trong tin thành `MUST`, `NICE`, `OTHER`. So được trực tiếp với cách gọi AI ở chặng 1.
- **Dịch vụ Python nhỏ** (FastAPI), Spring Boot gọi sang. Python không lắng nghe ngoài `127.0.0.1`.
- **Mô hình:** mốc so sánh là TF-IDF + hồi quy logistic; sau đó embedding `multilingual-e5-small` + hồi quy logistic. Cả hai huấn luyện được bằng CPU.
- **Dữ liệu:** khoảng 1.500 câu giả hoặc được phép dùng. Tôi sinh nháp, bạn rà nhãn. Dữ liệu sinh ra cho điểm cao hơn thực tế, nên bộ kiểm tra phải là câu bạn tự viết hoặc lấy từ tin thật đã bỏ thông tin định danh, và README phải nói rõ.

### Task 11: Bộ dữ liệu

**Files:** Create `cv-match/ml/data/{train,val,test}.jsonl`, `ml/dataset.py`, `ml/requirements.txt` (ghim phiên bản), `ml/tests/test_dataset.py`.

**Interfaces (Produces):** mỗi dòng `{"text": str, "label": "MUST|NICE|OTHER", "source_id": str}`; `load(path: str) -> list[Row]`.

**Test:** `test_labels_valid`, `test_no_source_in_two_splits`, `test_no_duplicate_text`, `test_each_label_at_least_15_percent`.

### Task 12: Huấn luyện và đánh giá

**Files:** Create `ml/train.py`, `ml/evaluate.py`, `ml/tests/test_train.py`.

**Interfaces (Produces):** `train(kind: Literal["tfidf","e5"], rows) -> Model`, `evaluate(model, rows) -> {"macro_f1": float, "per_label": dict, "ms_per_sentence": float}`; file model trong `ml/artifacts/` (không commit).

**Test:** `test_same_seed_same_predictions`, `test_saved_model_reloads`, `test_report_has_all_labels`. Chỉ chạy tập `test` một lần cho mỗi mô hình đã chốt.

### Task 13: Dịch vụ phân loại và nối vào backend

**Files:** Create `ml/serve.py`, `ml/tests/test_serve.py`, `ClassifierClient.java`, `LocalRequirementExtractor.java`; Modify `AnalysisService.java`, `application.yml`. Test `ClassifierClientTest.java`.

**Interfaces (Produces):** `POST /classify` `{"sentences": [str]}` trả `{"labels": [str], "scores": [float]}`; cấu hình `cvmatch.extractor=llm|local` (mặc định `llm`). Chế độ `local` lấy cả câu làm `skill` và `jdQuote`; bước đối chiếu CV vẫn dùng AI.

**Test:** `test_rejects_more_than_500_sentences`, `timeoutGivesClearError` (503 `CLASSIFIER_UNAVAILABLE`), `localModeSkipsLlmExtraction`, `llmModeUnchanged`.

### Task 14: So sánh và hoàn thiện hồ sơ

**Files:** Modify `EvalRunner.java`, `README.md`; Create `docs/comparison.md`, `docs/demo.md` (kịch bản demo 5 phút).

**Nội dung:** bảng LLM so với TF-IDF so với e5 theo macro F1, thời gian, chi phí mỗi lần; kết luận dùng cái nào và vì sao, kể cả khi mô hình tự huấn luyện thua.

---

## Để sau, chưa nằm trong kế hoạch

Triển khai công khai (cần đăng nhập và giới hạn lượt gọi trước), CI riêng, đọc CV ảnh quét.

## Rủi ro

- Môi trường cloud hiện tại chặn huggingface.co, nên bước tải model ở Task 8 và 12 phải chạy trên máy bạn hoặc sau khi bạn cho phép host này.
- Mỗi lần chạy đánh giá với AI thật đều tốn tiền.
