package vn.xnk.logistics.scan;

import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;
import vn.xnk.common.web.ApiException;
import vn.xnk.common.web.ErrorCode;

/**
 * Client clamd qua giao thức văn bản: {@code zINSTREAM} gửi nội dung theo từng khúc có tiền tố độ dài 4 byte
 * (big-endian), khúc có độ dài 0 kết thúc luồng (R19).
 */
@Component
public class ClamAvClient {

    static final int CHUNK_SIZE = 8192;

    private final ClamAvProperties props;

    public ClamAvClient(ClamAvProperties props) {
        this.props = props;
    }

    public ScanResult scan(byte[] content) {
        try (Socket socket = open()) {
            OutputStream out = new BufferedOutputStream(socket.getOutputStream());
            out.write("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII));
            for (int offset = 0; offset < content.length; offset += CHUNK_SIZE) {
                int length = Math.min(CHUNK_SIZE, content.length - offset);
                out.write(ByteBuffer.allocate(4).putInt(length).array());
                out.write(content, offset, length);
            }
            out.write(new byte[4]);
            out.flush();
            return parse(readReply(socket.getInputStream()));
        } catch (IOException ex) {
            throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Không kết nối được dịch vụ quét mã độc");
        }
    }

    /** {@code true} khi clamd trả lời PONG. Lỗi kết nối trả {@code false}. */
    public boolean ping() {
        try (Socket socket = open()) {
            socket.getOutputStream().write("zPING\0".getBytes(StandardCharsets.US_ASCII));
            socket.getOutputStream().flush();
            return "PONG".equals(readReply(socket.getInputStream()));
        } catch (IOException | ApiException ex) {
            return false;
        }
    }

    /** Đọc đến NUL hoặc hết luồng. */
    static String readReply(InputStream in) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1 && b != 0) {
            buffer.write(b);
        }
        return buffer.toString(StandardCharsets.UTF_8).trim();
    }

    /** Đầu ra mẫu: {@code stream: OK}, {@code stream: Eicar-Signature FOUND}, {@code INSTREAM size limit exceeded ERROR}. */
    static ScanResult parse(String reply) {
        if (reply.endsWith(" OK")) {
            return ScanResult.clean();
        }
        if (reply.endsWith(" FOUND")) {
            String signature = reply.substring(reply.indexOf(':') + 1, reply.length() - " FOUND".length()).trim();
            return new ScanResult(true, signature);
        }
        throw new ApiException(ErrorCode.DEPENDENCY_UNAVAILABLE, "Dịch vụ quét trả lời không hợp lệ: " + reply);
    }

    private Socket open() throws IOException {
        int timeout = (int) props.timeout().toMillis();
        Socket socket = new Socket();
        socket.connect(new InetSocketAddress(props.host(), props.port()), timeout);
        socket.setSoTimeout(timeout);
        return socket;
    }
}
