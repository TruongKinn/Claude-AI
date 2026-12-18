package vn.xnk.logistics.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/** Kiểm tra tệp theo nội dung (magic bytes), không theo phần mở rộng (research.md R19). */
class FileValidatorTest {

    private final FileValidator validator = new FileValidator();

    @Test
    void acceptsPdfByContent() {
        byte[] pdf = "%PDF-1.7\n1 0 obj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        assertThat(validator.validate(pdf)).isEqualTo(FileValidator.AllowedType.PDF);
    }

    @Test
    void acceptsPngAndJpegByContent() {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0, 0, 0};
        byte[] jpeg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10};
        assertThat(validator.validate(png)).isEqualTo(FileValidator.AllowedType.PNG);
        assertThat(validator.validate(jpeg)).isEqualTo(FileValidator.AllowedType.JPEG);
    }

    @Test
    void acceptsXlsxByContentOfTheZipPackage() throws Exception {
        assertThat(validator.validate(xlsx())).isEqualTo(FileValidator.AllowedType.XLSX);
    }

    @Test
    void zipWithoutWorkbookIsNotXlsx() throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            zip.putNextEntry(new ZipEntry("readme.txt"));
            zip.write("không phải bảng tính".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        assertRejected(bytes.toByteArray(), ErrorCode.UNSUPPORTED_MEDIA_TYPE);
    }

    @Test
    void executableRenamedToPdfIsRejectedWith415() {
        // Tệp PE (MZ) có đuôi .pdf: nội dung không khớp loại được phép.
        byte[] exe = new byte[]{'M', 'Z', (byte) 0x90, 0, 3, 0, 0, 0};
        assertRejected(exe, ErrorCode.UNSUPPORTED_MEDIA_TYPE);
    }

    @Test
    void emptyFileIsRejectedWith415() {
        assertRejected(new byte[0], ErrorCode.UNSUPPORTED_MEDIA_TYPE);
    }

    @Test
    void fileOverTwentyMegabytesIsRejectedWith413() {
        byte[] tooLarge = new byte[(int) FileValidator.MAX_SIZE_BYTES + 1];
        System.arraycopy("%PDF-".getBytes(StandardCharsets.US_ASCII), 0, tooLarge, 0, 5);
        assertRejected(tooLarge, ErrorCode.PAYLOAD_TOO_LARGE);
    }

    @Test
    void fileOfExactlyTwentyMegabytesIsAccepted() {
        byte[] max = new byte[(int) FileValidator.MAX_SIZE_BYTES];
        System.arraycopy("%PDF-".getBytes(StandardCharsets.US_ASCII), 0, max, 0, 5);
        assertThat(validator.validate(max)).isEqualTo(FileValidator.AllowedType.PDF);
    }

    private void assertRejected(byte[] content, ErrorCode expected) {
        assertThatThrownBy(() -> validator.validate(content))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(expected);
    }

    private static byte[] xlsx() throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
            zip.putNextEntry(new ZipEntry("[Content_Types].xml"));
            zip.write("<Types/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("xl/workbook.xml"));
            zip.write("<workbook/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return bytes.toByteArray();
    }
}
