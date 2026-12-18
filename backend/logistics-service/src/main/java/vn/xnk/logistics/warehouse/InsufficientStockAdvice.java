package vn.xnk.logistics.warehouse;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Đổi {@link InsufficientStockException} thành 422 RFC 9457 với {@code code = INSUFFICIENT_STOCK}. Ưu tiên cao hơn
 * {@code ProblemDetailsAdvice} của xnk-common (handler {@code Exception}) để không bị nuốt thành INTERNAL_ERROR.
 */
@RestControllerAdvice(assignableTypes = StockController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class InsufficientStockAdvice {

    private static final String TYPE = "https://xnk.example/problems/validation-error";

    @ExceptionHandler(InsufficientStockException.class)
    ResponseEntity<ProblemDetail> handle(InsufficientStockException ex, HttpServletRequest request) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, ex.getMessage());
        problem.setType(URI.create(TYPE));
        problem.setTitle("validation-error");
        problem.setInstance(URI.create(request.getRequestURI()));
        problem.setProperty("code", InsufficientStockException.CODE);
        return ResponseEntity.unprocessableEntity()
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem);
    }
}
