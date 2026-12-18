package vn.xnk.master.partner;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.audit.Audited;
import vn.xnk.common.security.AccessContext;
import vn.xnk.common.security.ScopeSpecifications;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.catalog.CurrencyRepository;
import vn.xnk.master.common.CursorSupport;
import vn.xnk.master.common.MasterEventPublisher;
import vn.xnk.master.partner.PartnerDtos.ContactView;
import vn.xnk.master.partner.PartnerDtos.ContactWrite;
import vn.xnk.master.partner.PartnerDtos.PartnerView;
import vn.xnk.master.partner.PartnerDtos.PartnerWrite;

/**
 * Đối tác. Đọc đi qua phạm vi (FR-004, FR-025): đối tác ngoài phạm vi là 404. Thay đổi phát
 * {@code partner.changed} qua outbox trong cùng transaction. Không gửi số thuế hoặc tài khoản ngân hàng ra sự kiện
 * (events.md, schema partner.changed).
 */
@Service
public class PartnerService {

    private final PartnerRepository partners;
    private final CurrencyRepository currencies;
    private final ColumnEncryptor crypto;
    private final MasterEventPublisher events;

    public PartnerService(PartnerRepository partners, CurrencyRepository currencies, ColumnEncryptor crypto,
            MasterEventPublisher events) {
        this.partners = partners;
        this.currencies = currencies;
        this.crypto = crypto;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public CursorPage<PartnerView> list(AccessContext ctx, PartnerType type, String country, String q,
            String cursor, int limit) {
        Specification<Partner> spec = ScopeSpecifications.<Partner>of(ctx).and(CursorSupport.afterCursor(cursor));
        if (type != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("type"), type));
        }
        if (country != null && !country.isBlank()) {
            String code = country.trim().toUpperCase(Locale.ROOT);
            spec = spec.and((root, query, cb) -> cb.equal(root.get("country"), code));
        }
        if (q != null && !q.isBlank()) {
            String pattern = CursorSupport.likePattern(q);
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("name")), pattern),
                    cb.like(cb.lower(root.get("code")), pattern)));
        }
        CursorPage<Partner> page = CursorSupport.page(partners, spec, limit);
        boolean canSeeSecrets = ctx.hasPermission("partner:manage");
        return new CursorPage<>(page.items().stream().map(p -> toView(p, canSeeSecrets)).toList(),
                page.nextCursor());
    }

    @Transactional(readOnly = true)
    public PartnerView get(AccessContext ctx, UUID id) {
        return toView(findScoped(ctx, id), ctx.hasPermission("partner:manage"));
    }

    @Transactional
    @Audited(action = "partner.create", entityType = "Partner")
    public PartnerView create(AccessContext ctx, UUID id, PartnerWrite cmd) {
        String code = cmd.code().trim();
        if (partners.existsByCode(code)) {
            throw invalid("code", "Mã đối tác đã tồn tại");
        }
        String defaultCurrency = requireCurrency(cmd.defaultCurrency());
        Partner partner = new Partner(id, code, cmd.name(), cmd.country(), cmd.type());
        partner.update(cmd.name(), cmd.country(), cmd.type(), cmd.address(), defaultCurrency);
        partner.replaceEncryptedSecrets(crypto.encrypt(blankToNull(cmd.taxNo())),
                crypto.encrypt(blankToNull(cmd.bankAccount())));
        partner.replaceContacts(newContacts(partner, cmd.contacts()));
        partners.saveAndFlush(partner);
        publishChanged(partner);
        return toView(partner, ctx.hasPermission("partner:manage"));
    }

    @Transactional
    @Audited(action = "partner.update", entityType = "Partner")
    public PartnerView update(AccessContext ctx, UUID id, long expectedVersion, PartnerWrite cmd) {
        Partner partner = findScoped(ctx, id);
        if (partner.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT,
                    "Dữ liệu đã được thay đổi bởi người khác, vui lòng tải lại");
        }
        if (!partner.getCode().equals(cmd.code().trim())) {
            throw invalid("code", "Mã đối tác không được đổi");
        }
        String defaultCurrency = requireCurrency(cmd.defaultCurrency());
        partner.update(cmd.name(), cmd.country(), cmd.type(), cmd.address(), defaultCurrency);
        partner.replaceEncryptedSecrets(
                resolveSecret(cmd.taxNo(), partner.getTaxNoEnc()),
                resolveSecret(cmd.bankAccount(), partner.getBankAccountEnc()));
        partner.replaceContacts(newContacts(partner, cmd.contacts()));
        partners.saveAndFlush(partner);
        publishChanged(partner);
        return toView(partner, ctx.hasPermission("partner:manage"));
    }

    public Partner findScoped(AccessContext ctx, UUID id) {
        return partners.findScopedById(id, ctx)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Không tìm thấy đối tác"));
    }

    /**
     * Giá trị bí mật khi sửa. Vắng mặt (null) hoặc rỗng thì không đổi: giữ nguyên bản mã hóa cũ, không xóa. Giá
     * trị che trả về ({@code ****1234}) khi client gửi lại nguyên văn cũng giữ bản mã hóa cũ. Chỉ giá trị mới mới
     * được mã hóa và ghi.
     */
    String resolveSecret(String incoming, String existingEnc) {
        if (incoming == null || incoming.isBlank()) {
            return existingEnc;
        }
        String existingPlain = crypto.decrypt(existingEnc);
        if (existingPlain != null && incoming.equals(ColumnEncryptor.mask(existingPlain))) {
            return existingEnc;
        }
        return crypto.encrypt(incoming);
    }

    private PartnerView toView(Partner partner, boolean canSeeSecrets) {
        String taxNo = crypto.decrypt(partner.getTaxNoEnc());
        String bankAccount = crypto.decrypt(partner.getBankAccountEnc());
        if (!canSeeSecrets) {
            taxNo = ColumnEncryptor.mask(taxNo);
            bankAccount = ColumnEncryptor.mask(bankAccount);
        }
        List<ContactView> contacts = partner.getContacts().stream()
                .map(c -> new ContactView(c.getName(), c.getEmail(), c.getPhone()))
                .toList();
        return new PartnerView(partner.getId(), partner.getCode(), partner.getName(), partner.getCountry(),
                partner.getType(), partner.getAddress(), partner.getDefaultCurrency(), taxNo, bankAccount,
                contacts, partner.getStatus(), partner.getVersion());
    }

    private List<PartnerContact> newContacts(Partner partner, List<ContactWrite> contacts) {
        return contacts.stream()
                .map(c -> new PartnerContact(vn.xnk.common.util.Ids.newUuidV7(), partner, c.name(), c.email(),
                        c.phone()))
                .toList();
    }

    private void publishChanged(Partner partner) {
        events.publish("partner.changed", "Partner", partner.getId(), Map.of(
                "partnerId", partner.getId().toString(),
                "code", partner.getCode(),
                "name", partner.getName(),
                "status", partner.getStatus().name()));
    }

    private String requireCurrency(String code) {
        if (code == null) {
            return null;
        }
        if (!currencies.existsById(code)) {
            throw invalid("defaultCurrency", "Đồng tiền không tồn tại: " + code);
        }
        return code;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_ERROR, "Dữ liệu không hợp lệ").withFieldError(field, message);
    }
}
