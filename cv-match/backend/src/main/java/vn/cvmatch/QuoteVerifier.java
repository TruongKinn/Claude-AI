package vn.cvmatch;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/** Câu trích chỉ được tin khi nó thật sự nằm trong văn bản gốc. */
public final class QuoteVerifier {
    private static final Pattern SPACES = Pattern.compile("[\\s\\u00A0]+");

    private QuoteVerifier() {}

    static String normalize(String text) {
        var composed = Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        return SPACES.matcher(composed).replaceAll(" ").strip();
    }

    public static boolean contains(String source, String quote) {
        if (source == null || quote == null) {
            return false;
        }
        var needle = normalize(quote);
        if (needle.isEmpty()) {
            return false;
        }
        var haystack = normalize(source);
        for (int at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
            if (boundary(haystack, at - 1, needle.charAt(0))
                    && boundary(haystack, at + needle.length(), needle.charAt(needle.length() - 1))) {
                return true;
            }
        }
        return false;
    }

    /** Chỉ coi là dính liền khi cả hai phía đều là chữ hoặc số. */
    private static boolean boundary(String text, int outside, char edge) {
        return outside < 0 || outside >= text.length()
                || !Character.isLetterOrDigit(edge) || !Character.isLetterOrDigit(text.charAt(outside));
    }
}
