package vn.xnk.common.authz;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

/**
 * Nạp {@code authz/permission-matrix.yaml} (nguồn: contracts/permissions.md mục 1 đến 3). Dùng cho test phân quyền
 * và cho bộ sinh ca kiểm thử; không dùng ở runtime. Runtime lấy quyền từ bảng {@code master.role_permission}.
 */
public final class PermissionMatrix {

    public static final String RESOURCE = "/authz/permission-matrix.yaml";
    private static final YAMLMapper YAML = YAMLMapper.builder().build();

    public record Permission(String code, String group, boolean implicit, String description) {
    }

    public record Role(String code, String realm, boolean proposed, String description, Set<String> permissions) {
    }

    private final Map<String, Permission> permissions;
    private final Map<String, Role> roles;

    private PermissionMatrix(Map<String, Permission> permissions, Map<String, Role> roles) {
        this.permissions = permissions;
        this.roles = roles;
    }

    public static PermissionMatrix load() {
        try (InputStream in = PermissionMatrix.class.getResourceAsStream(RESOURCE)) {
            if (in == null) {
                throw new IllegalStateException("Thiếu tài nguyên " + RESOURCE);
            }
            return parse(YAML.readTree(in));
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    static PermissionMatrix parse(JsonNode root) {
        Map<String, Permission> permissions = new LinkedHashMap<>();
        for (JsonNode p : root.path("permissions")) {
            Permission permission = new Permission(text(p, "code"), text(p, "group"),
                    p.path("implicit").asBoolean(false), text(p, "description"));
            if (permissions.put(permission.code(), permission) != null) {
                throw new IllegalStateException("Quyền trùng: " + permission.code());
            }
        }
        Map<String, Role> roles = new LinkedHashMap<>();
        for (JsonNode r : root.path("roles")) {
            Set<String> granted = new LinkedHashSet<>();
            for (JsonNode p : r.path("permissions")) {
                granted.add(p.asString());
            }
            Role role = new Role(text(r, "code"), text(r, "realm"), r.path("proposed").asBoolean(false),
                    text(r, "description"), granted);
            if (roles.put(role.code(), role) != null) {
                throw new IllegalStateException("Role trùng: " + role.code());
            }
        }
        return new PermissionMatrix(permissions, roles);
    }

    public Collection<Role> roles() {
        return roles.values();
    }

    public Collection<Permission> permissions() {
        return permissions.values();
    }

    public Set<String> permissionCodes() {
        return permissions.keySet();
    }

    public Role role(String code) {
        Role role = roles.get(code);
        if (role == null) {
            throw new IllegalArgumentException("Không có role " + code);
        }
        return role;
    }

    public Set<String> permissionsOf(String roleCode) {
        return role(roleCode).permissions();
    }

    /** Các role có quyền này, theo thứ tự khai báo. */
    public List<String> rolesGranting(String permission) {
        List<String> result = new ArrayList<>();
        for (Role role : roles.values()) {
            if (role.permissions().contains(permission)) {
                result.add(role.code());
            }
        }
        return result;
    }

    /** Quyền mọi người dùng đã đăng nhập có (không gắn với role). */
    public Set<String> implicitPermissions() {
        Set<String> result = new LinkedHashSet<>();
        for (Permission p : permissions.values()) {
            if (p.implicit()) {
                result.add(p.code());
            }
        }
        return result;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asString();
    }
}
