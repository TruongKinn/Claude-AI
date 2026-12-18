package vn.xnk.finance.rate;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Adapter CSV đầu tiên (R13). Tệp có tiêu đề {@code rate_date,currency,rate_to_base}; ngày dạng ISO (yyyy-MM-dd).
 * Dòng sai ném {@link IllegalArgumentException} kèm số dòng.
 */
@Component
public class CsvRateProvider implements ExchangeRateProvider {

    public static final String SOURCE = "CSV";

    public record CsvRow(LocalDate rateDate, String currency, BigDecimal rateToBase) {
    }

    @Override
    public String source() {
        return SOURCE;
    }

    public List<CsvRow> parse(InputStream input) {
        List<CsvRow> rows = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            String line;
            int number = 0;
            while ((line = reader.readLine()) != null) {
                number++;
                if (number == 1 || line.isBlank()) {
                    continue;
                }
                String[] parts = line.split(",", -1);
                if (parts.length != 3) {
                    throw new IllegalArgumentException("Dòng " + number + ": cần 3 cột rate_date,currency,rate_to_base");
                }
                try {
                    rows.add(new CsvRow(LocalDate.parse(parts[0].trim()), parts[1].trim().toUpperCase(),
                            new BigDecimal(parts[2].trim())));
                } catch (RuntimeException ex) {
                    throw new IllegalArgumentException("Dòng " + number + ": dữ liệu không hợp lệ", ex);
                }
            }
        } catch (IOException ex) {
            throw new IllegalArgumentException("Không đọc được tệp CSV", ex);
        }
        return rows;
    }
}
