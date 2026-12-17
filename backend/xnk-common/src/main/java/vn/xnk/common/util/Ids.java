package vn.xnk.common.util;

import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.UUID;

/** Sinh UUIDv7 (khóa chính theo data-model.md mục 0), theo RFC 9562. */
public final class Ids {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Clock CLOCK = Clock.systemUTC();

    private Ids() {
    }

    public static UUID newUuidV7() {
        return newUuidV7(CLOCK.millis());
    }

    static UUID newUuidV7(long epochMillis) {
        ByteBuffer buf = ByteBuffer.allocate(16);
        // Byte 0-5: 48 bit mili giây; byte 6-7: version 7 cùng 12 bit ngẫu nhiên.
        buf.putLong(0, (epochMillis & 0xFFFF_FFFF_FFFFL) << 16);
        buf.putShort(6, (short) (0x7000 | RANDOM.nextInt(0x1000)));
        // Byte 8-15: variant 10xx và 62 bit ngẫu nhiên.
        byte[] tail = new byte[8];
        RANDOM.nextBytes(tail);
        tail[0] = (byte) ((tail[0] & 0x3F) | 0x80);
        buf.put(8, tail);
        return new UUID(buf.getLong(0), buf.getLong(8));
    }
}
