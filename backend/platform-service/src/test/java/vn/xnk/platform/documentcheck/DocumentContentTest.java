package vn.xnk.platform.documentcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class DocumentContentTest {

    static byte[] workbook(int rows) throws IOException {
        try (XSSFWorkbook book = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var sheet = book.createSheet("Hóa đơn");
            CellStyle grouped = book.createCellStyle();
            grouped.setDataFormat(book.createDataFormat().getFormat("#,##0"));
            for (int i = 0; i < rows; i++) {
                Row row = sheet.createRow(i);
                row.createCell(0).setCellValue("CF-01");
                row.createCell(2).setCellValue(1234);
                row.getCell(2).setCellStyle(grouped);
                row.createCell(3).setCellValue(1.234);
                row.createCell(4).setCellValue(0.1 + 0.2);
            }
            book.write(out);
            return out.toByteArray();
        }
    }

    @Test
    void nhậnLoạiTheoNộiDung() {
        assertThat(DocumentContent.of("%PDF-1.7 x".getBytes(StandardCharsets.US_ASCII))).get()
                .isInstanceOfSatisfying(DocumentContent.Binary.class,
                        b -> assertThat(b.mediaType()).isEqualTo("application/pdf"));
        assertThat(DocumentContent.of(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1})).get()
                .isInstanceOfSatisfying(DocumentContent.Binary.class, b -> assertThat(b.isImage()).isTrue());
        assertThat(DocumentContent.of(new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'})).get()
                .isInstanceOfSatisfying(DocumentContent.Binary.class,
                        b -> assertThat(b.mediaType()).isEqualTo("image/png"));
        assertThat(DocumentContent.of("<html>".getBytes(StandardCharsets.US_ASCII))).isEmpty();
        assertThat(DocumentContent.of(new byte[0])).isEmpty();
    }

    @Test
    void xlsxThànhVănBảnVớiSốKhôngMơHồ() throws Exception {
        assertThat(DocumentContent.of(workbook(1))).get().isInstanceOfSatisfying(DocumentContent.Text.class,
                t -> assertThat(t.text()).isEqualTo("## Hóa đơn\nA=CF-01\tC=1234\tD=1.2340\tE=0.3\n"));
    }

    @Test
    void xlsxQuáDàiHoặcHỏngBịTừChối() throws Exception {
        assertThat(DocumentContent.of(workbook(5_000))).isEmpty();
        assertThat(DocumentContent.of(new byte[] {'P', 'K', 3, 4, 9, 9, 9})).isEmpty();
    }

    @Test
    void zipBombBịChặn() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            zip.putNextEntry(new ZipEntry("xl/worksheets/sheet1.xml"));
            byte[] zeros = new byte[1024 * 1024];
            for (int i = 0; i < 110; i++) {
                zip.write(zeros);
            }
            zip.closeEntry();
        }
        assertThat(out.size()).isLessThan(1024 * 1024);
        assertThat(DocumentContent.of(out.toByteArray())).isEmpty();
    }
}
