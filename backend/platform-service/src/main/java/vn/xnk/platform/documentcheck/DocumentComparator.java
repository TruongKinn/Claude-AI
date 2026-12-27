package vn.xnk.platform.documentcheck;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import vn.xnk.platform.documentcheck.CheckTypes.Code;
import vn.xnk.platform.documentcheck.CheckTypes.ExtractedLine;
import vn.xnk.platform.documentcheck.CheckTypes.Extraction;
import vn.xnk.platform.documentcheck.CheckTypes.Finding;
import vn.xnk.platform.documentcheck.CheckTypes.Kind;
import vn.xnk.platform.documentcheck.CheckTypes.OrderData;
import vn.xnk.platform.documentcheck.CheckTypes.OrderLine;
import vn.xnk.platform.documentcheck.CheckTypes.Outcome;
import vn.xnk.platform.documentcheck.CheckTypes.Result;
import vn.xnk.platform.documentcheck.CheckTypes.Severity;

/**
 * So dữ liệu trích từ chứng từ với đơn hàng (thiết kế F5). Java thuần, không gọi AI: AI chỉ trích chữ, mọi kết luận
 * nằm ở đây.
 * <ul>
 *   <li>Ghép dòng theo SKU trước, rồi theo mô tả đã chuẩn hóa nếu chỉ khớp đúng một sản phẩm.</li>
 *   <li>Các dòng cùng SKU được cộng lại trước khi so (chứng từ hay tách một mặt hàng theo kiện).</li>
 *   <li>Thành tiền và tổng tiền cho phép lệch 0.01; số lượng phải bằng đúng; đơn giá phải bằng đúng tới 4 số lẻ,
 *       hoặc tới số chữ số lẻ mà chứng từ in nếu ít hơn. Phiếu đóng gói chỉ so số lượng.</li>
 *   <li>Dòng có mã hàng lạ nhưng mô tả khớp vẫn được so số liệu, kèm cảnh báo để không kết luận là khớp.</li>
 *   <li>Số mơ hồ chỉ được nhận khi có cách đọc khớp giá trị mong đợi, ngược lại là UNREADABLE.</li>
 * </ul>
 */
public final class DocumentComparator {

    static final BigDecimal MONEY_TOLERANCE = new BigDecimal("0.01");
    /** Số chữ số lẻ của đơn giá trên đơn hàng. */
    private static final int PRICE_SCALE = 4;
    /** Số giá trị mơ hồ tối đa trong một tổng; nhiều hơn thì coi là không đọc được (tránh bùng nổ tổ hợp). */
    private static final int MAX_AMBIGUOUS = 12;
    private static final int MAX_SHOWN_CHARS = 200;

    private DocumentComparator() {
    }

    /** Các dòng của đơn cùng một SKU. */
    private record Group(String label, List<OrderLine> lines) {
    }

    /** Một dòng chứng từ không ghép được, kèm số thứ tự (từ 1). */
    private record Unresolved(int position, ExtractedLine line) {
    }

    /** {@code foreignSku}: dòng có mã hàng không thuộc đơn, chỉ ghép được nhờ mô tả. */
    private record Matching(Map<String, List<ExtractedLine>> matched, List<Unresolved> unresolved,
            List<Unresolved> foreignSku) {
    }

    private enum State { EQUAL, DIFFERENT, UNREADABLE }

    /**
     * @param otherLines dòng hàng của lần đối chiếu gần nhất với loại chứng từ còn lại; null hoặc rỗng thì bỏ qua
     */
    public static Outcome compare(Kind kind, Extraction document, OrderData order, List<ExtractedLine> otherLines) {
        return new Run(kind, order).execute(document, otherLines);
    }

    /** Các dòng của đơn chưa ghép được với dòng nào của chứng từ, để người gọi tra thêm tên sản phẩm. */
    static List<OrderLine> unmatched(Extraction document, OrderData order) {
        Run run = new Run(Kind.PACKING_LIST, order);
        Matching matching = run.match(document.lines());
        if (matching.unresolved().isEmpty()) {
            return List.of();
        }
        return run.groups.entrySet().stream()
                .filter(e -> !matching.matched().containsKey(e.getKey()))
                .map(e -> e.getValue().lines().get(0))
                .toList();
    }

    private static final class Run {

        private final Kind kind;
        private final OrderData order;
        private final Map<String, Group> groups = new LinkedHashMap<>();
        private final List<Finding> findings = new ArrayList<>();
        private int compared;

        Run(Kind kind, OrderData order) {
            this.kind = kind;
            this.order = order;
            int position = 0;
            for (OrderLine line : order.lines()) {
                position++;
                boolean noSku = line.sku() == null || line.sku().isBlank();
                String key = noSku ? "#" + position : exact(line.sku());
                groups.computeIfAbsent(key, k -> new Group(noSku ? k : line.sku().trim(), new ArrayList<>()))
                        .lines().add(line);
            }
        }

        Outcome execute(Extraction document, List<ExtractedLine> otherLines) {
            if (kind == Kind.COMMERCIAL_INVOICE) {
                compareCurrency(document.currency());
            }
            if (document.lines().isEmpty()) {
                unreadable("lines", null, null, "Không đọc được dòng hàng nào trên chứng từ");
            } else {
                Matching matching = match(document.lines());
                matching.matched().forEach((key, lines) -> compareGroup(groups.get(key), lines));
                reportUnmatched(matching);
                compareAcross(matching, otherLines);
            }
            if (kind == Kind.COMMERCIAL_INVOICE && order.total() != null) {
                compareSum("total", Code.TOTAL, "Tổng tiền", singleton(document.total()), order.total(),
                        MONEY_TOLERANCE);
            }
            return new Outcome(result(), List.copyOf(findings));
        }

        private Result result() {
            if (findings.stream().anyMatch(f -> f.severity() == Severity.MISMATCH)) {
                return Result.MISMATCHED;
            }
            boolean unreadable = findings.stream().anyMatch(f -> f.code() == Code.UNREADABLE);
            return compared == 0 || unreadable ? Result.INCONCLUSIVE : Result.MATCHED;
        }

        // ---- Ghép dòng ----

        private Matching match(List<ExtractedLine> lines) {
            Map<String, List<ExtractedLine>> matched = new LinkedHashMap<>();
            List<Unresolved> unresolved = new ArrayList<>();
            List<Unresolved> foreignSku = new ArrayList<>();
            int position = 0;
            for (ExtractedLine line : lines) {
                position++;
                String key = bySku(line.sku());
                if (key == null) {
                    key = byDescription(line.description());
                    if (key != null && line.sku() != null && !line.sku().isBlank()) {
                        foreignSku.add(new Unresolved(position, line));
                    }
                }
                if (key == null) {
                    unresolved.add(new Unresolved(position, line));
                } else {
                    matched.computeIfAbsent(key, k -> new ArrayList<>()).add(line);
                }
            }
            return new Matching(matched, unresolved, foreignSku);
        }

        /** Khớp nguyên SKU; không có thì khớp bỏ dấu gạch, khoảng trắng nếu chỉ một SKU của đơn thỏa. */
        private String bySku(String sku) {
            if (sku == null || sku.isBlank()) {
                return null;
            }
            String exact = exact(sku);
            if (groups.containsKey(exact)) {
                return exact;
            }
            String compact = compact(sku);
            return compact.isEmpty() ? null : only(key -> compact(key).equals(compact));
        }

        /** Mô tả bằng tên hoặc chứa nguyên SKU; không có thì chứa nguyên tên. Khớp từ hai sản phẩm trở lên là bỏ. */
        private String byDescription(String description) {
            String text = normalise(description);
            if (text.isEmpty()) {
                return null;
            }
            Set<String> strong = keys(key -> hasName(key, text::equals)
                    || !key.startsWith("#") && compact(key).length() >= 3 && containsWords(text, normalise(key)));
            if (!strong.isEmpty()) {
                return strong.size() == 1 ? strong.iterator().next() : null;
            }
            return only(key -> hasName(key, name -> name.length() >= 5 && containsWords(text, name)));
        }

        private boolean hasName(String key, java.util.function.Predicate<String> test) {
            return groups.get(key).lines().stream().map(OrderLine::name).map(DocumentComparator::normalise)
                    .anyMatch(name -> !name.isEmpty() && test.test(name));
        }

        private Set<String> keys(java.util.function.Predicate<String> test) {
            return groups.keySet().stream().filter(test).collect(Collectors.toCollection(LinkedHashSet::new));
        }

        private String only(java.util.function.Predicate<String> test) {
            Set<String> found = keys(test);
            return found.size() == 1 ? found.iterator().next() : null;
        }

        private void reportUnmatched(Matching matching) {
            for (Unresolved u : matching.foreignSku()) {
                unreadable("lines[" + u.position() + "]", null, u.line().sku(), "Mã hàng ở dòng " + u.position()
                        + " trên chứng từ không thuộc đơn; chỉ ghép được theo mô tả, cần kiểm tra lại");
            }
            boolean uncertain = false;
            for (Unresolved u : matching.unresolved()) {
                ExtractedLine line = u.line();
                String field = "lines[" + u.position() + "]";
                if (line.sku() != null && !line.sku().isBlank()) {
                    add(Severity.MISMATCH, Code.LINE_EXTRA, field, null, line.sku(),
                            "Dòng " + u.position() + " trên chứng từ có mã hàng không thuộc đơn");
                } else {
                    uncertain = true;
                    unreadable(field, null, line.description(),
                            "Không ghép được dòng " + u.position() + " với sản phẩm nào của đơn");
                }
            }
            for (Map.Entry<String, Group> e : groups.entrySet()) {
                if (!matching.matched().containsKey(e.getKey())) {
                    // Còn dòng chưa ghép được thì chưa chắc là thiếu: chỉ cảnh báo.
                    add(uncertain ? Severity.WARNING : Severity.MISMATCH, Code.LINE_MISSING,
                            "lines[" + e.getValue().label() + "]", e.getValue().label(), null,
                            "Không thấy sản phẩm " + e.getValue().label() + " của đơn trên chứng từ");
                }
            }
        }

        // ---- So giá trị ----

        private void compareCurrency(String raw) {
            String actual = currencyCode(raw);
            if (actual == null) {
                unreadable("currency", order.currency(), raw, "Không đọc được đồng tiền trên chứng từ");
                return;
            }
            compared++;
            if (!actual.equalsIgnoreCase(order.currency())) {
                add(Severity.MISMATCH, Code.CURRENCY, "currency", order.currency(), actual,
                        "Đồng tiền trên chứng từ khác với đơn");
            }
        }

        private void compareGroup(Group group, List<ExtractedLine> lines) {
            String prefix = "lines[" + group.label() + "].";
            BigDecimal quantity = sum(group, OrderLine::quantity);
            if (quantity != null) {
                compareSum(prefix + "quantity", Code.QUANTITY, "Số lượng của " + group.label(),
                        values(lines, ExtractedLine::quantity), quantity, BigDecimal.ZERO);
            }
            if (kind == Kind.PACKING_LIST) {
                return;
            }
            comparePrices(prefix + "unitPrice", group, lines);
            BigDecimal lineTotal = sum(group, OrderLine::lineTotal);
            if (lineTotal != null) {
                compareSum(prefix + "lineTotal", Code.LINE_TOTAL, "Thành tiền của " + group.label(),
                        values(lines, ExtractedLine::lineTotal), lineTotal, MONEY_TOLERANCE);
            }
        }

        /** Mỗi đơn giá trên chứng từ phải bằng một đơn giá của sản phẩm đó trong đơn. */
        private void comparePrices(String field, Group group, List<ExtractedLine> lines) {
            List<BigDecimal> expected = group.lines().stream().map(OrderLine::unitPrice).filter(Objects::nonNull)
                    .toList();
            if (expected.isEmpty()) {
                return;
            }
            String shown = expected.stream().map(DocumentComparator::plain).distinct()
                    .collect(Collectors.joining(" / "));
            for (String raw : new LinkedHashSet<>(values(lines, ExtractedLine::unitPrice))) {
                List<BigDecimal> readings = NumberReader.read(raw);
                long matches = readings.stream().filter(r -> expected.stream()
                        .anyMatch(e -> samePrice(r, e))).count();
                if (matches == 1) {
                    compared++;
                } else if (readings.size() == 1) {
                    compared++;
                    add(Severity.MISMATCH, Code.UNIT_PRICE, field, shown, raw,
                            "Đơn giá của " + group.label() + " khác với đơn");
                } else {
                    unreadable(field, shown, raw, "Không đọc chắc chắn được đơn giá của " + group.label());
                }
            }
        }

        private void compareSum(String field, Code code, String what, List<String> raws, BigDecimal expected,
                BigDecimal tolerance) {
            State state = stateOf(raws, expected, tolerance);
            String shown = raws.stream().map(r -> r == null ? "?" : r).collect(Collectors.joining(" + "));
            String actual = raws.stream().allMatch(Objects::isNull) ? null : shown;
            if (state == State.UNREADABLE) {
                unreadable(field, plain(expected), actual, what + ": không đọc chắc chắn được giá trị trên chứng từ");
                return;
            }
            compared++;
            if (state == State.DIFFERENT) {
                add(Severity.MISMATCH, code, field, plain(expected), actual, what + " khác với đơn");
            }
        }

        /** Đối chiếu chéo số lượng với chứng từ loại kia đã đối chiếu trước đó của cùng đơn. */
        private void compareAcross(Matching mine, List<ExtractedLine> otherLines) {
            if (otherLines == null || otherLines.isEmpty()) {
                return;
            }
            Map<String, List<ExtractedLine>> theirs = match(otherLines).matched();
            for (Map.Entry<String, List<ExtractedLine>> e : mine.matched().entrySet()) {
                List<ExtractedLine> counterpart = theirs.get(e.getKey());
                if (counterpart == null) {
                    continue;
                }
                Group group = groups.get(e.getKey());
                BigDecimal expected = sum(group, OrderLine::quantity);
                BigDecimal here = quantityOf(e.getValue(), expected);
                BigDecimal there = quantityOf(counterpart, expected);
                if (here == null || there == null) {
                    continue; // Phía không đọc được đã có cảnh báo ở lần đối chiếu của chứng từ đó.
                }
                compared++;
                if (here.compareTo(there) != 0) {
                    add(Severity.MISMATCH, Code.CROSS_DOCUMENT_QUANTITY, "lines[" + group.label() + "].quantity",
                            plain(there), plain(here), "Số lượng của " + group.label() + " khác với "
                                    + kind.other().label() + " đã đối chiếu gần nhất của đơn");
                }
            }
        }

        private static BigDecimal quantityOf(List<ExtractedLine> lines, BigDecimal expected) {
            List<List<BigDecimal>> readings = values(lines, ExtractedLine::quantity).stream()
                    .map(NumberReader::read).toList();
            if (readings.stream().allMatch(r -> r.size() == 1)) {
                return readings.stream().map(r -> r.get(0)).reduce(BigDecimal.ZERO, BigDecimal::add);
            }
            return expected != null && stateOf(values(lines, ExtractedLine::quantity), expected, BigDecimal.ZERO)
                    == State.EQUAL ? expected : null;
        }

        private void unreadable(String field, String expected, String actual, String message) {
            add(Severity.WARNING, Code.UNREADABLE, field, expected, actual, message);
        }

        private void add(Severity severity, Code code, String field, String expected, String actual,
                String message) {
            findings.add(new Finding(severity, code, field, cut(expected), cut(actual), message));
        }
    }

    private static State stateOf(List<String> raws, BigDecimal expected, BigDecimal tolerance) {
        BigDecimal certain = BigDecimal.ZERO;
        List<List<BigDecimal>> ambiguous = new ArrayList<>();
        for (String raw : raws) {
            List<BigDecimal> readings = NumberReader.read(raw);
            if (readings.isEmpty()) {
                return State.UNREADABLE;
            }
            if (readings.size() == 1) {
                certain = certain.add(readings.get(0));
            } else {
                ambiguous.add(readings);
            }
        }
        if (ambiguous.isEmpty()) {
            return near(certain, expected, tolerance) ? State.EQUAL : State.DIFFERENT;
        }
        if (ambiguous.size() > MAX_AMBIGUOUS) {
            return State.UNREADABLE;
        }
        return anySumMatches(ambiguous, 0, certain, expected, tolerance) ? State.EQUAL : State.UNREADABLE;
    }

    private static boolean anySumMatches(List<List<BigDecimal>> ambiguous, int index, BigDecimal sum,
            BigDecimal expected, BigDecimal tolerance) {
        if (index == ambiguous.size()) {
            return near(sum, expected, tolerance);
        }
        return ambiguous.get(index).stream()
                .anyMatch(r -> anySumMatches(ambiguous, index + 1, sum.add(r), expected, tolerance));
    }

    /** Tổng của nhóm; null nếu có dòng của đơn thiếu giá trị (không so được). */
    private static BigDecimal sum(Group group, Function<OrderLine, BigDecimal> field) {
        BigDecimal total = BigDecimal.ZERO;
        for (OrderLine line : group.lines()) {
            BigDecimal value = field.apply(line);
            if (value == null) {
                return null;
            }
            total = total.add(value);
        }
        return total;
    }

    private static List<String> values(List<ExtractedLine> lines, Function<ExtractedLine, String> field) {
        List<String> out = new ArrayList<>();
        lines.forEach(line -> out.add(field.apply(line)));
        return out;
    }

    private static List<String> singleton(String value) {
        List<String> out = new ArrayList<>();
        out.add(value);
        return out;
    }

    private static boolean near(BigDecimal a, BigDecimal b, BigDecimal tolerance) {
        return a.subtract(b).abs().compareTo(tolerance) <= 0;
    }

    /** So tới 4 số lẻ; chứng từ in ít số lẻ hơn thì đơn giá của đơn được làm tròn tới đúng số chữ số đã in. */
    private static boolean samePrice(BigDecimal printed, BigDecimal expected) {
        int scale = Math.min(printed.scale(), PRICE_SCALE);
        return printed.setScale(scale, RoundingMode.HALF_UP)
                .compareTo(expected.setScale(scale, RoundingMode.HALF_UP)) == 0;
    }

    private static String plain(BigDecimal value) {
        return value.signum() == 0 ? "0" : value.stripTrailingZeros().toPlainString();
    }

    private static String cut(String value) {
        return value == null || value.length() <= MAX_SHOWN_CHARS ? value : value.substring(0, MAX_SHOWN_CHARS) + "…";
    }

    /** Mã ISO hoặc ký hiệu không mơ hồ. "$" và "¥" dùng cho nhiều đồng tiền nên coi là không đọc được. */
    private static String currencyCode(String raw) {
        if (raw == null) {
            return null;
        }
        String text = raw.trim().toUpperCase(Locale.ROOT);
        return switch (text) {
            case "US$", "USD$" -> "USD";
            case "€" -> "EUR";
            case "₫", "Đ", "VNĐ" -> "VND";
            default -> text.matches("[A-Z]{3}") ? text : null;
        };
    }

    private static String exact(String sku) {
        return sku.trim().toUpperCase(Locale.ROOT);
    }

    private static String compact(String sku) {
        return sku.toUpperCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
    }

    private static boolean containsWords(String text, String words) {
        return !words.isEmpty() && (" " + text + " ").contains(" " + words + " ");
    }

    /** Bỏ dấu, chữ thường, mọi ký tự khác chữ và số thành một dấu cách. */
    static String normalise(String text) {
        if (text == null) {
            return "";
        }
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replace('đ', 'd').replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
    }
}
