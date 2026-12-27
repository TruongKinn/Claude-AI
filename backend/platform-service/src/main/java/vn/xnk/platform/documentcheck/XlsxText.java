package vn.xnk.platform.documentcheck;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.MathContext;
import java.util.Locale;
import java.util.Optional;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.xml.parsers.ParserConfigurationException;
import org.apache.poi.openxml4j.exceptions.OpenXML4JException;
import org.apache.poi.openxml4j.opc.OPCPackage;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.util.XMLHelper;
import org.apache.poi.xssf.eventusermodel.ReadOnlySharedStringsTable;
import org.apache.poi.xssf.eventusermodel.XSSFReader;
import org.apache.poi.xssf.eventusermodel.XSSFSheetXMLHandler;
import org.apache.poi.xssf.eventusermodel.XSSFSheetXMLHandler.SheetContentsHandler;
import org.apache.poi.xssf.usermodel.XSSFComment;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.XMLReader;

/**
 * Đổi XLSX thành văn bản (mỗi hàng một dòng, ô cách nhau bằng tab) vì nhà cung cấp AI không nhận trực tiếp XLSX.
 * Đọc theo luồng, giữ nguyên giới hạn chống zip bomb mặc định của POI và chặn thêm tổng dung lượng sau giải nén.
 * Quá giới hạn thì trả rỗng thay vì cắt bớt: đối chiếu trên dữ liệu thiếu sẽ báo sai.
 */
final class XlsxText {

    static final int MAX_CHARS = 100_000;
    private static final long MAX_UNZIPPED_BYTES = 100L * 1024 * 1024;
    private static final int MAX_SHEETS = 10;

    /** Dừng đọc khi văn bản vượt giới hạn; không cần stack trace. */
    private static final class TooLarge extends RuntimeException {

        TooLarge() {
            super(null, null, false, false);
        }
    }

    private XlsxText() {
    }

    /** @return văn bản, hoặc rỗng khi tệp hỏng, quá lớn hoặc không có dữ liệu */
    static Optional<String> read(byte[] content) {
        try {
            if (unzippedTooLarge(content)) {
                return Optional.empty();
            }
            StringBuilder out = new StringBuilder();
            try (OPCPackage pkg = OPCPackage.open(new ByteArrayInputStream(content))) {
                XSSFReader reader = new XSSFReader(pkg);
                ReadOnlySharedStringsTable strings = new ReadOnlySharedStringsTable(pkg);
                XSSFReader.SheetIterator sheets = (XSSFReader.SheetIterator) reader.getSheetsData();
                int count = 0;
                while (sheets.hasNext()) {
                    if (++count > MAX_SHEETS) {
                        return Optional.empty();
                    }
                    try (InputStream sheet = sheets.next()) {
                        out.append("## ").append(oneLine(sheets.getSheetName())).append('\n');
                        XMLReader parser = XMLHelper.newXMLReader();
                        parser.setContentHandler(new XSSFSheetXMLHandler(reader.getStylesTable(), null, strings,
                                new Rows(out), new PlainNumbers(), false));
                        parser.parse(new InputSource(sheet));
                    }
                }
            }
            return out.toString().isBlank() ? Optional.empty() : Optional.of(out.toString());
        } catch (IOException | OpenXML4JException | SAXException | ParserConfigurationException
                | RuntimeException ex) {
            // Tệp hỏng, có mật khẩu hoặc bị POI chặn vì nghi zip bomb: người gọi báo không đọc được.
            return Optional.empty();
        }
    }

    private static boolean unzippedTooLarge(byte[] content) throws IOException {
        long total = 0;
        byte[] buffer = new byte[8192];
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(content))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                int read;
                while ((read = zip.read(buffer)) > 0) {
                    total += read;
                    if (total > MAX_UNZIPPED_BYTES) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private static String oneLine(String text) {
        return text == null ? "" : text.replaceAll("\\p{Cntrl}+", " ").trim();
    }

    /** Ghi từng ô; ô trống ở giữa không giữ chỗ vì mỗi ô đã kèm tên cột. */
    private static final class Rows implements SheetContentsHandler {

        private final StringBuilder out;

        Rows(StringBuilder out) {
            this.out = out;
        }

        @Override
        public void startRow(int rowNum) {
            // Dòng mới được ngắt ở endRow.
        }

        @Override
        public void endRow(int rowNum) {
            if (out.charAt(out.length() - 1) != '\n') {
                out.append('\n');
            }
        }

        @Override
        public void cell(String reference, String value, XSSFComment comment) {
            String text = oneLine(value);
            if (text.isEmpty()) {
                return;
            }
            if (out.charAt(out.length() - 1) != '\n') {
                out.append('\t');
            }
            out.append(reference == null ? "" : reference.replaceAll("\\d", "") + "=").append(text);
            if (out.length() > MAX_CHARS) {
                throw new TooLarge();
            }
        }
    }

    /**
     * Số trong ô được ghi dạng thập phân trơn thay vì theo định dạng hiển thị ("1,234"), để bộ đọc số không phải
     * đoán. Đúng 3 số lẻ thì thêm một số 0 ("1.2340") vì "1.234" còn đọc được thành 1234. Ngày tháng giữ nguyên.
     */
    private static final class PlainNumbers extends DataFormatter {

        PlainNumbers() {
            super(Locale.US);
        }

        @Override
        public String formatRawCellContents(double value, int formatIndex, String formatString) {
            if (DateUtil.isADateFormat(formatIndex, formatString) || Double.isNaN(value) || Double.isInfinite(value)) {
                return super.formatRawCellContents(value, formatIndex, formatString);
            }
            // 15 chữ số có nghĩa là độ chính xác của Excel; bỏ sai số nhị phân như 0.30000000000000004.
            BigDecimal plain = new BigDecimal(value).round(new MathContext(15)).stripTrailingZeros();
            if (plain.scale() == 3) {
                plain = plain.setScale(4);
            }
            return plain.toPlainString();
        }
    }
}
