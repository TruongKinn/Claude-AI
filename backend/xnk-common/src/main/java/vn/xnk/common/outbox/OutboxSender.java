package vn.xnk.common.outbox;

/** Nơi nhận sự kiện từ outbox. Ném lỗi nếu chưa xác nhận được; relay sẽ dừng và thử lại sau. */
@FunctionalInterface
public interface OutboxSender {

    void send(String topic, String key, String payload);
}
