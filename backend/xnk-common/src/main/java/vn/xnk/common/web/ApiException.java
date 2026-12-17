package vn.xnk.common.web;

import java.util.ArrayList;
import java.util.List;

/** Lỗi nghiệp vụ có mã ổn định; được {@link ProblemDetailsAdvice} đổi thành RFC 9457. */
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final List<FieldViolation> fieldErrors = new ArrayList<>();

    public ApiException(ErrorCode code, String detail) {
        super(detail);
        this.code = code;
    }

    public ErrorCode getCode() {
        return code;
    }

    public List<FieldViolation> getFieldErrors() {
        return List.copyOf(fieldErrors);
    }

    public ApiException withFieldError(String field, String message) {
        fieldErrors.add(new FieldViolation(field, message, code.name()));
        return this;
    }
}
