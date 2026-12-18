package vn.xnk.finance.common;

import java.util.UUID;

/** Người thực hiện của job hệ thống (không có userId). Dùng làm createdBy và updatedBy. */
public final class FinanceSystem {

    public static final UUID ACTOR = new UUID(0L, 0L);

    private FinanceSystem() {
    }
}
