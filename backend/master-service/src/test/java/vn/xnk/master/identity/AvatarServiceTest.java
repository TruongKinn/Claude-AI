package vn.xnk.master.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

class AvatarServiceTest {

    private final AvatarService service = new AvatarService(mock(UserAvatarRepository.class),
            mock(AccessContextService.class));

    @Test
    void detectsJpegPngAndWebpBySignature() {
        assertThat(AvatarService.detectContentType(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0}))
                .contains("image/jpeg");
        assertThat(AvatarService.detectContentType(new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0}))
                .contains("image/png");
        assertThat(AvatarService.detectContentType(
                "RIFF\0\0\0\0WEBPVP8 ".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1)))
                .contains("image/webp");
    }

    @Test
    void rejectsContentWithoutImageSignature() {
        assertThat(AvatarService.detectContentType("<html><script>".getBytes())).isEmpty();
        assertThat(AvatarService.detectContentType(new byte[0])).isEmpty();
        assertThat(AvatarService.detectContentType(null)).isEmpty();
    }

    @Test
    void rejectsFileOverTwoMegabytes() {
        byte[] big = new byte[(int) AvatarService.MAX_BYTES + 1];
        MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", big);

        assertThatThrownBy(() -> service.replace("sub", file))
                .isInstanceOf(ApiException.class)
                .extracting("code")
                .isEqualTo(ErrorCode.PAYLOAD_TOO_LARGE);
    }

    @Test
    void rejectsEmptyFile() {
        MockMultipartFile empty = new MockMultipartFile("file", "a.png", "image/png", new byte[0]);

        assertThatThrownBy(() -> service.replace("sub", empty))
                .isInstanceOf(ApiException.class)
                .extracting("code")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }
}
