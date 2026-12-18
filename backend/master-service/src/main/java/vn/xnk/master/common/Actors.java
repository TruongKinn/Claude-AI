package vn.xnk.master.common;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** Tên người thực hiện cho cột kiểm toán: {@code sub} của JWT, hoặc {@code system} khi không có người dùng. */
public final class Actors {

    public static final String SYSTEM = "system";

    private Actors() {
    }

    public static String currentName() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt) {
            return jwt.getToken().getSubject();
        }
        return SYSTEM;
    }
}
