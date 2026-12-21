package vn.xnk.master.identity;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;
import vn.xnk.master.identity.IdentityDtos.CurrentUser;

/**
 * Thông tin, quyền và phạm vi của người đăng nhập (master-service.yaml, /me). Không cần permission riêng.
 * Ảnh đại diện chỉ thao tác trên tài khoản của chính người gọi.
 */
@RestController
@RequestMapping("/api/master/v1/me")
public class MeController {

    private final UserService users;
    private final AvatarService avatars;

    public MeController(UserService users, AvatarService avatars) {
        this.users = users;
        this.avatars = avatars;
    }

    @GetMapping
    public CurrentUser getCurrentUser() {
        return users.currentUser(subject());
    }

    @PutMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CurrentUser replaceAvatar(@RequestParam("file") MultipartFile file) {
        String sub = subject();
        avatars.replace(sub, file);
        return users.currentUser(sub);
    }

    @GetMapping("/avatar")
    public ResponseEntity<byte[]> getAvatar() {
        UserAvatar avatar = avatars.get(subject());
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(avatar.getContentType()))
                .cacheControl(CacheControl.noCache())
                .body(avatar.getData());
    }

    @DeleteMapping("/avatar")
    public CurrentUser removeAvatar() {
        String sub = subject();
        avatars.remove(sub);
        return users.currentUser(sub);
    }

    private static String subject() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt)) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED, "Chưa đăng nhập");
        }
        return jwt.getToken().getSubject();
    }
}
