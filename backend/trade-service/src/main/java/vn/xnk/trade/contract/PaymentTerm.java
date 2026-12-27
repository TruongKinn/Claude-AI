package vn.xnk.trade.contract;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;

/** Một dòng điều khoản thanh toán của hợp đồng. {@code percent} luôn có đúng 2 số lẻ để so sánh bằng equals. */
@Embeddable
public record PaymentTerm(
        @Column(name = "percent", nullable = false, precision = 5, scale = 2) BigDecimal percent,
        @Enumerated(EnumType.STRING) @Column(name = "trigger_event", nullable = false, length = 20)
        PaymentTrigger trigger,
        @Column(name = "days", nullable = false) int days) {
}
