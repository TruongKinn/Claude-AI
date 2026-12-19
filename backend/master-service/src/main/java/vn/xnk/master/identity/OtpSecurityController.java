package vn.xnk.master.identity;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.event.EventEnvelope;
import vn.xnk.common.security.AccessContextResolver;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.master.identity.OtpSecurityDtos.OtpSecurityStatus;
import vn.xnk.master.identity.OtpSecurityDtos.OtpSecurityUpdate;

/** Công tắc OTP cho quản trị viên (master-service.yaml, tag security). Chỉ user:manage (QUAN_TRI). */
@RestController
@RequestMapping("/api/master/v1/security")
public class OtpSecurityController {

    private final OtpSecurityService otp;
    private final AccessContextResolver resolver;

    public OtpSecurityController(OtpSecurityService otp, AccessContextResolver resolver) {
        this.otp = otp;
        this.resolver = resolver;
    }

    @GetMapping("/otp")
    @RequiresPermission("user:manage")
    public OtpSecurityStatus getOtpSecurity() {
        return otp.status();
    }

    @PutMapping("/otp")
    @RequiresPermission("user:manage")
    public OtpSecurityStatus setOtpSecurity(@Valid @RequestBody OtpSecurityUpdate body) {
        var ctx = resolver.current();
        return otp.update(body.enabled(), EventEnvelope.Actor.user(ctx.userId(), null, null),
                String.valueOf(ctx.userId()));
    }
}
