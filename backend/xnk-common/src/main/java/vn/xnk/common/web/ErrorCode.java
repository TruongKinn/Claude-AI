package vn.xnk.common.web;

import org.springframework.http.HttpStatus;

/**
 * Mã lỗi máy ổn định (contracts/api-conventions.md mục 3, contracts/permissions.md mục 5).
 * {@code problemSlug} chọn tiêu đề theo khóa {@code problem.<slug>.title} trong messages.
 */
public enum ErrorCode {
    BAD_REQUEST(HttpStatus.BAD_REQUEST, "bad-request"),
    IDEMPOTENCY_KEY_REQUIRED(HttpStatus.BAD_REQUEST, "bad-request"),
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "unauthorized"),
    ACCESS_DENIED(HttpStatus.FORBIDDEN, "forbidden"),
    SELF_APPROVAL_FORBIDDEN(HttpStatus.FORBIDDEN, "forbidden"),
    APPROVAL_ROLE_REQUIRED(HttpStatus.FORBIDDEN, "forbidden"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "not-found"),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "method-not-allowed"),
    PAYLOAD_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE, "payload-too-large"),
    UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "unsupported-media-type"),
    PRECONDITION_REQUIRED(HttpStatus.PRECONDITION_REQUIRED, "precondition-required"),
    INVALID_STATE_TRANSITION(HttpStatus.CONFLICT, "conflict"),
    VERSION_CONFLICT(HttpStatus.CONFLICT, "conflict"),
    IDEMPOTENCY_REQUEST_IN_PROGRESS(HttpStatus.CONFLICT, "conflict"),
    VALIDATION_ERROR(HttpStatus.UNPROCESSABLE_ENTITY, "validation-error"),
    SCOPE_VALUE_LIMIT_EXCEEDED(HttpStatus.UNPROCESSABLE_ENTITY, "validation-error"),
    SCOPE_CURRENCY_DENIED(HttpStatus.UNPROCESSABLE_ENTITY, "validation-error"),
    SCOPE_PARTNER_DENIED(HttpStatus.UNPROCESSABLE_ENTITY, "validation-error"),
    IDEMPOTENCY_KEY_REUSED(HttpStatus.UNPROCESSABLE_ENTITY, "validation-error"),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "rate-limited"),
    DEPENDENCY_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "unavailable"),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "internal-error");

    private final HttpStatus status;
    private final String problemSlug;

    ErrorCode(HttpStatus status, String problemSlug) {
        this.status = status;
        this.problemSlug = problemSlug;
    }

    public HttpStatus status() {
        return status;
    }

    public String problemSlug() {
        return problemSlug;
    }
}
