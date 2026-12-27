package vn.xnk.platform.documentcheck;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;

/** Máy chủ HTTP trên loopback đóng vai service khác, kho tệp và nhà cung cấp AI; không có lời gọi mạng thật. */
final class FakeHttp implements AutoCloseable {

    record Received(String method, String path, String query, Headers headers, String body) {
    }

    private record Reply(int status, String location, byte[] body) {
    }

    private final HttpServer server;
    private final Map<String, Reply> replies = new ConcurrentHashMap<>();
    final List<Received> received = new CopyOnWriteArrayList<>();

    FakeHttp() {
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
        server.setExecutor(Executors.newCachedThreadPool(r -> {
            Thread t = new Thread(r, "fake-http");
            t.setDaemon(true);
            return t;
        }));
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            received.add(new Received(exchange.getRequestMethod(), path, exchange.getRequestURI().getRawQuery(),
                    exchange.getRequestHeaders(),
                    new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
            Reply reply = replies.getOrDefault(path, new Reply(404, null, "{}".getBytes(StandardCharsets.UTF_8)));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            if (reply.location() != null) {
                exchange.getResponseHeaders().set("Location", reply.location());
            }
            exchange.sendResponseHeaders(reply.status(), reply.body().length == 0 ? -1 : reply.body().length);
            try (var out = exchange.getResponseBody()) {
                out.write(reply.body());
            } catch (IOException ignored) {
                // Phía gọi ngắt sớm (tệp quá lớn) là tình huống được kiểm.
            }
        });
        server.start();
    }

    String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    void reply(String path, int status, String body) {
        reply(path, status, body.getBytes(StandardCharsets.UTF_8));
    }

    void reply(String path, int status, byte[] body) {
        replies.put(path, new Reply(status, null, body));
    }

    void redirect(String path, String location) {
        replies.put(path, new Reply(302, location, new byte[0]));
    }

    List<Received> requests(String path) {
        return received.stream().filter(r -> r.path().equals(path)).toList();
    }

    void reset() {
        replies.clear();
        received.clear();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
