package vn.xnk.master.identity;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.security.Realm;
import vn.xnk.common.security.RequiresPermission;
import vn.xnk.common.util.Ids;
import vn.xnk.common.web.CursorPage;
import vn.xnk.common.web.ETagSupport;
import vn.xnk.master.identity.IdentityDtos.RolesRequest;
import vn.xnk.master.identity.IdentityDtos.ScopeSet;
import vn.xnk.master.identity.IdentityDtos.UserCreate;
import vn.xnk.master.identity.IdentityDtos.UserUpdate;
import vn.xnk.master.identity.IdentityDtos.UserView;

/** Người dùng (master-service.yaml, tag users). Mọi thao tác ghi cần user:manage. */
@RestController
@RequestMapping("/api/master/v1")
public class UserController {

    private final UserService users;

    public UserController(UserService users) {
        this.users = users;
    }

    @GetMapping("/users")
    @RequiresPermission("user:read")
    public CursorPage<UserView> listUsers(@RequestParam(required = false) Integer limit,
            @RequestParam(required = false) String cursor,
            @RequestParam(required = false) Realm realm,
            @RequestParam(required = false) UserStatus status,
            @RequestParam(required = false) String q) {
        return users.list(realm, status, q, cursor, CursorPage.normalizeLimit(limit));
    }

    @PostMapping("/users")
    @RequiresPermission("user:manage")
    public ResponseEntity<UserView> createUser(@Valid @RequestBody UserCreate body) {
        UUID id = Ids.newUuidV7();
        UserView created = users.create(id, body);
        return ResponseEntity.created(URI.create("/api/master/v1/users/" + id))
                .eTag(ETagSupport.etag(created.version()))
                .body(created);
    }

    @GetMapping("/users/{id}")
    @RequiresPermission("user:read")
    public ResponseEntity<UserView> getUser(@PathVariable UUID id) {
        UserView view = users.get(id);
        return ResponseEntity.ok().eTag(ETagSupport.etag(view.version())).body(view);
    }

    @PatchMapping("/users/{id}")
    @RequiresPermission("user:manage")
    public ResponseEntity<UserView> updateUser(@PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = false) String ifMatch,
            @Valid @RequestBody UserUpdate body) {
        UserView updated = users.update(id, ETagSupport.requireVersion(ifMatch), body);
        return ResponseEntity.ok().eTag(ETagSupport.etag(updated.version())).body(updated);
    }

    @PutMapping("/users/{id}/roles")
    @RequiresPermission("user:manage")
    public ResponseEntity<Void> setUserRoles(@PathVariable UUID id, @Valid @RequestBody RolesRequest body) {
        users.setRoles(id, body.roles());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/users/{id}/scopes")
    @RequiresPermission("user:manage")
    public ResponseEntity<Void> setUserScopes(@PathVariable UUID id, @Valid @RequestBody ScopeSet body) {
        users.setScopes(id, body);
        return ResponseEntity.noContent().build();
    }
}
