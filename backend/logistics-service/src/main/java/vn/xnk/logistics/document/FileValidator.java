package vn.xnk.logistics.document;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Kiểm tra tệp theo nội dung (magic bytes), không theo phần mở rộng (research.md R19). Chỉ nhận PDF, XLSX, PNG, JPEG
 * và tối đa 20 MB (FR-014). Vượt kích thước trả 413, sai loại trả 415.
 */
@Component
public class FileValidator {

    public static final long MAX_SIZE_BYTES = 20L * 1024 * 1024;

    private static final String WORKBOOK_ENTRY = "xl/workbook.xml";

    public enum AllowedType {
        PDF("application/pdf"),
        XLSX("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        PNG("image/png"),
        JPEG("image/jpeg");

        private final String contentType;

        AllowedType(String contentType) {
            this.contentType = contentType;
        }

        public String contentType() {
            return contentType;
        }
    }

    /** @throws ApiException 413 nếu quá 20 MB, 415 nếu nội dung không thuộc loại được phép */
    public AllowedType validate(byte[] content) {
        if (content.length > MAX_SIZE_BYTES) {
            throw new ApiException(ErrorCode.PAYLOAD_TOO_LARGE, "Tệp vượt quá 20 MB");
        }
        if (startsWith(content, 0, "%PDF-")) {
            return AllowedType.PDF;
        }
        if (startsWithBytes(content, (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n')) {
            return AllowedType.PNG;
        }
        if (startsWithBytes(content, (byte) 0xFF, (byte) 0xD8, (byte) 0xFF)) {
            return AllowedType.JPEG;
        }
        if (startsWithBytes(content, 'P', 'K', 0x03, 0x04) && isXlsx(content)) {
            return AllowedType.XLSX;
        }
        throw new ApiException(ErrorCode.UNSUPPORTED_MEDIA_TYPE,
                "Loại tệp không được phép: chỉ PDF, XLSX, PNG hoặc JPEG");
    }

    private static boolean isXlsx(byte[] content) {
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(content))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (WORKBOOK_ENTRY.equals(entry.getName())) {
                    return true;
                }
            }
            return false;
        } catch (IOException ex) {
            return false;
        }
    }

    private static boolean startsWith(byte[] content, int offset, String prefix) {
        byte[] expected = prefix.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        if (content.length < offset + expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if (content[offset + i] != expected[i]) {
                return false;
            }
        }
        return true;
    }

    private static boolean startsWithBytes(byte[] content, int... expected) {
        if (content.length < expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if (content[i] != (byte) expected[i]) {
                return false;
            }
        }
        return true;
    }
}
