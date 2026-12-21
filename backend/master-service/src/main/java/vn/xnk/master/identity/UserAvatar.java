package vn.xnk.master.identity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.util.UUID;
import vn.xnk.master.common.BaseEntity;

/** Ảnh đại diện của một tài khoản (bảng user_avatar, V6). Tối đa một bản ghi cho mỗi người dùng. */
@Entity
@Table(name = "user_avatar")
public class UserAvatar extends BaseEntity {

    @Column(name = "user_id", nullable = false, unique = true)
    private UUID userId;

    @Column(name = "content_type", nullable = false, length = 20)
    private String contentType;

    @Column(name = "data", nullable = false)
    private byte[] data;

    protected UserAvatar() {
    }

    public UserAvatar(UUID id, UUID userId) {
        super(id);
        this.userId = userId;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getContentType() {
        return contentType;
    }

    public byte[] getData() {
        return data;
    }

    public void setImage(String contentType, byte[] data) {
        this.contentType = contentType;
        this.data = data;
    }
}
