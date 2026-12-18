package vn.xnk.finance.recon;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.finance.ledger.AccountItem;
import vn.xnk.finance.ledger.AccountItemRepository;
import vn.xnk.finance.ledger.LedgerService;
import vn.xnk.finance.ref.RefOrder;
import vn.xnk.finance.ref.RefOrderRepository;
import vn.xnk.finance.ledger.PaymentRepository;

/**
 * Đối soát tệp ngân hàng (FR-022). Tệp CSV có tiêu đề {@code order_no,amount,currency,paid_at}. Mỗi dòng khớp với công nợ AR
 * đang mở của đơn cùng số, cùng đồng tiền, trong phạm vi người gọi; khớp thì ghi thanh toán {@code RECON_FILE}. Dòng
 * không khớp được đếm, không làm hỏng cả tệp. Phân tích đồng bộ; chỉ lưu sha256 và số dòng.
 */
@Service
public class ReconciliationService {

    static final String HEADER = "order_no,amount,currency,paid_at";

    private final ReconciliationFileRepository files;
    private final RefOrderRepository refOrders;
    private final AccountItemRepository items;
    private final LedgerService ledger;
    private final PaymentRepository payments;

    public ReconciliationService(ReconciliationFileRepository files, RefOrderRepository refOrders,
            AccountItemRepository items, LedgerService ledger, PaymentRepository payments) {
        this.files = files;
        this.refOrders = refOrders;
        this.items = items;
        this.ledger = ledger;
        this.payments = payments;
    }

    public record Row(String orderNo, BigDecimal amount, String currency, Instant paidAt) {
    }

    /** Nhận và đối soát một tệp. Không có {@code @Transactional} bao ngoài: mỗi thanh toán tự có giao dịch riêng. */
    public ReconciliationFile importFile(AccessContext ctx, String fileName, InputStream content) {
        byte[] bytes = readAll(content);
        List<Row> rows = parse(bytes);
        ReconciliationFile file = new ReconciliationFile(Ids.newUuidV7(), fileName, sha256(bytes), rows.size(),
                ctx.branchIds().isEmpty() ? null : ctx.branchIds().iterator().next(), ctx.userId());
        if (file.getBranchId() == null) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Không có chi nhánh để đối soát");
        }
        file.setStatus(ReconciliationFile.RUNNING);
        files.save(file);

        int matched = 0;
        for (Row row : rows) {
            if (matchAndPost(ctx, file, row)) {
                matched++;
            }
        }
        file.markMatched(matched);
        file.setStatus(ReconciliationFile.DONE);
        return files.save(file);
    }

    private boolean matchAndPost(AccessContext ctx, ReconciliationFile file, Row row) {
        Optional<RefOrder> order = refOrders.findFirstByNo(row.orderNo());
        if (order.isEmpty() || !order.get().getCurrency().equals(row.currency())) {
            return false;
        }
        Optional<AccountItem> item = items.findAllByOrderIdAndKind(order.get().getId(), "AR").stream()
                .filter(i -> AccountItem.OPEN.equals(i.getStatus()) || AccountItem.PARTIAL.equals(i.getStatus()))
                .findFirst();
        if (item.isEmpty() || !ScopeSpecifications.allows(ctx, item.get().getBranchId(), item.get().getPartnerId(),
                item.get().getCurrency())) {
            return false;
        }
        AccountItem ar = item.get();
        BigDecimal allocated = row.amount().min(ar.getOutstandingAmount());
        try {
            ledger.post(ctx, new LedgerService.Posting("IN", ar.getPartnerId(), ar.getBranchId(), ar.getCurrency(),
                    row.amount(), row.paidAt(), List.of(new LedgerService.Allocation(ar.getId(), allocated)),
                    LedgerService.METHOD_RECON, file.getId()));
            return true;
        } catch (ApiException ex) {
            return false;
        }
    }

    static List<Row> parse(byte[] bytes) {
        List<Row> rows = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(new java.io.ByteArrayInputStream(bytes),
                StandardCharsets.UTF_8))) {
            String header = reader.readLine();
            if (header == null || !HEADER.equals(header.trim())) {
                throw invalid("Tiêu đề tệp phải là " + HEADER);
            }
            String line;
            int number = 1;
            while ((line = reader.readLine()) != null) {
                number++;
                if (line.isBlank()) {
                    continue;
                }
                String[] parts = line.split(",", -1);
                if (parts.length != 4) {
                    throw invalid("Dòng " + number + ": cần 4 cột");
                }
                try {
                    rows.add(new Row(parts[0].trim(), new BigDecimal(parts[1].trim()), parts[2].trim().toUpperCase(),
                            Instant.parse(parts[3].trim())));
                } catch (RuntimeException ex) {
                    throw invalid("Dòng " + number + ": dữ liệu không hợp lệ");
                }
            }
        } catch (IOException ex) {
            throw invalid("Không đọc được tệp");
        }
        return rows;
    }

    private static byte[] readAll(InputStream in) {
        try {
            return in.readAllBytes();
        } catch (IOException ex) {
            throw invalid("Không đọc được tệp");
        }
    }

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Tệp đối soát không hợp lệ")
                .withFieldError("file", message);
    }
}
