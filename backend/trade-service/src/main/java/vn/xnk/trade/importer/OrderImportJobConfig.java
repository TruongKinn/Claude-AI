package vn.xnk.trade.importer;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Hạ tầng chạy job nhập đơn hàng. Một luồng nền xử lý tuần tự các job: job chạy lâu không chiếm nhiều luồng và không
 * tranh tài nguyên với yêu cầu HTTP. Khóa ShedLock theo job (R21) vẫn chặn chạy trùng giữa các instance.
 */
@Configuration(proxyBeanMethods = false)
public class OrderImportJobConfig {

    @Bean(destroyMethod = "shutdown")
    public ExecutorService orderImportExecutor() {
        return Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "order-import");
            thread.setDaemon(true);
            return thread;
        });
    }
}
