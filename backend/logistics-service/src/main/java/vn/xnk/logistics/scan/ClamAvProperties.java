package vn.xnk.logistics.scan;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Địa chỉ clamd (R19). Mặc định cổng 3310 theo giao thức clamd. */
@ConfigurationProperties("xnk.malware-scan.clamav")
public record ClamAvProperties(
        @DefaultValue("localhost") String host,
        @DefaultValue("3310") int port,
        @DefaultValue("PT30S") Duration timeout) {
}
