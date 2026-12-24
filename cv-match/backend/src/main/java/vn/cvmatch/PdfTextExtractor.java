package vn.cvmatch;

import java.io.IOException;
import java.util.Arrays;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

@Component
public class PdfTextExtractor {
    static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final byte[] MAGIC = {'%', 'P', 'D', 'F', '-'};

    public String extract(byte[] pdf) {
        if (pdf.length > MAX_BYTES) {
            throw new ApiException(413, "FILE_TOO_LARGE", "File CV vượt quá 5 MB.");
        }
        if (pdf.length < MAGIC.length || !Arrays.equals(pdf, 0, MAGIC.length, MAGIC, 0, MAGIC.length)) {
            throw invalid();
        }
        String text;
        try (var document = Loader.loadPDF(pdf)) {
            if (document.isEncrypted()) {
                throw invalid();
            }
            text = new PDFTextStripper().getText(document).strip();
        } catch (IOException e) {
            throw invalid();
        }
        if (text.isEmpty()) {
            throw new ApiException(422, "NO_TEXT", "PDF không có chữ (có thể là ảnh quét).");
        }
        return text;
    }

    private static ApiException invalid() {
        return new ApiException(400, "INVALID_FILE", "File không phải PDF đọc được (hỏng hoặc có mật khẩu).");
    }
}
