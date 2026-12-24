package vn.cvmatch;

import java.util.ArrayList;
import java.util.List;

/** Chia theo dòng (đoạn, gạch đầu dòng) và gộp lại, mỗi đoạn tối đa 800 ký tự. */
public final class Chunker {
    static final int MAX = 800;

    private Chunker() {}

    public static List<String> split(String text) {
        var chunks = new ArrayList<String>();
        var current = new StringBuilder();
        for (var line : text.split("\\R")) {
            var rest = line.strip();
            if (rest.isEmpty()) {
                continue;
            }
            if (current.length() + rest.length() + 1 > MAX) {
                flush(chunks, current);
            }
            while (rest.length() > MAX) {
                int cut = rest.lastIndexOf(' ', MAX);
                if (cut <= 0) {
                    cut = MAX;
                }
                chunks.add(rest.substring(0, cut).strip());
                rest = rest.substring(cut).strip();
            }
            if (!current.isEmpty()) {
                current.append('\n');
            }
            current.append(rest);
        }
        flush(chunks, current);
        return chunks;
    }

    private static void flush(List<String> chunks, StringBuilder current) {
        if (!current.isEmpty()) {
            chunks.add(current.toString());
            current.setLength(0);
        }
    }
}
