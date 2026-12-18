package vn.xnk.master.partner;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** Hình dạng JSON của đối tác (master-service.yaml, PartnerWrite và Partner). */
public final class PartnerDtos {

    private PartnerDtos() {
    }

    public record ContactWrite(
            @NotBlank @Size(max = 200) String name,
            @Email @Size(max = 254) String email,
            @Size(max = 50) String phone) {
    }

    public record PartnerWrite(
            @NotBlank @Size(max = 30) String code,
            @NotBlank @Size(max = 200) String name,
            @NotNull @Pattern(regexp = "[A-Z]{2}") String country,
            @NotNull PartnerType type,
            @Size(max = 300) String address,
            @Pattern(regexp = "[A-Z]{3}") String defaultCurrency,
            @Size(max = 50) String taxNo,
            @Size(max = 50) String bankAccount,
            @Valid List<ContactWrite> contacts) {

        public PartnerWrite {
            contacts = contacts == null ? List.of() : List.copyOf(contacts);
        }
    }

    public record ContactView(String name, String email, String phone) {
    }

    /** taxNo và bankAccount được che ({@code ****1234}) nếu người gọi không có partner:manage (FR-032). */
    public record PartnerView(
            UUID id,
            String code,
            String name,
            String country,
            PartnerType type,
            String address,
            String defaultCurrency,
            String taxNo,
            String bankAccount,
            List<ContactView> contacts,
            PartnerStatus status,
            long version) {
    }
}
