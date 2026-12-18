package vn.xnk.trade.importer;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

/**
 * Đọc tệp XLSX nhập đơn hàng. Sheet đầu tiên, dòng 1 là tiêu đề. Cột: số hợp đồng, ngày đơn, SKU, số lượng, đơn giá.
 * Chỉ đọc thành chuỗi thô; kiểm tra từng dòng do {@link OrderImportService} làm. Dòng trống bị bỏ qua nhưng vẫn giữ số
 * dòng Excel để báo lỗi đúng dòng.
 */
@Component
class OrderImportRowReader {

    private static final DataFormatter FORMAT = new DataFormatter();

    /** {@code rowNo} là số dòng Excel (từ 1, dòng tiêu đề là 1). */
    record RawRow(int rowNo, String contractNo, String orderDate, String sku, String quantity, String unitPrice) {
    }

    List<RawRow> read(byte[] xlsx) throws IOException {
        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            List<RawRow> rows = new ArrayList<>();
            for (Row row : sheet) {
                if (row.getRowNum() == 0) {
                    continue;
                }
                RawRow raw = new RawRow(row.getRowNum() + 1, text(row, 0), text(row, 1), text(row, 2),
                        text(row, 3), text(row, 4));
                if (isBlank(raw)) {
                    continue;
                }
                rows.add(raw);
            }
            return rows;
        }
    }

    private static String text(Row row, int column) {
        Cell cell = row.getCell(column);
        if (cell == null || cell.getCellType() == CellType.BLANK) {
            return "";
        }
        if (cell.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
            return cell.getLocalDateTimeCellValue().toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE);
        }
        return FORMAT.formatCellValue(cell).trim();
    }

    private static boolean isBlank(RawRow row) {
        return row.contractNo().isEmpty() && row.orderDate().isEmpty() && row.sku().isEmpty()
                && row.quantity().isEmpty() && row.unitPrice().isEmpty();
    }
}
