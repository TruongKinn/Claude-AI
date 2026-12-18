package vn.xnk.logistics.scan;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.xnk.common.web.ApiException;
import vn.xnk.logistics.document.DocumentFile;
import vn.xnk.logistics.document.DocumentFileRepository;
import vn.xnk.logistics.storage.ObjectStorageClient;

/**
 * Quét tệp PENDING bằng ClamAV (R19, FR-014): CLEAN chuyển sang khóa cuối, INFECTED chuyển sang khu cách ly.
 * Tệp chưa quét được (ClamAV hoặc MinIO lỗi) giữ PENDING để lần sau thử lại.
 */
@Service
public class ScanService {

    public static final String QUARANTINE_PREFIX = "quarantine/";
    private static final Logger log = LoggerFactory.getLogger(ScanService.class);

    private final DocumentFileRepository files;
    private final ObjectStorageClient storage;
    private final ClamAvClient clamAv;

    public ScanService(DocumentFileRepository files, ObjectStorageClient storage, ClamAvClient clamAv) {
        this.files = files;
        this.storage = storage;
        this.clamAv = clamAv;
    }

    /** @return số tệp đã xử lý trong lượt này */
    @Transactional
    public int scanPending() {
        List<DocumentFile> batch = files.findTop20ByScanStatusOrderByUploadedAtAsc(ScanStatus.PENDING);
        for (DocumentFile file : batch) {
            try {
                scanOne(file);
            } catch (ApiException ex) {
                log.warn("Chưa quét được tệp {}: {}", file.getId(), ex.getMessage());
            }
        }
        return batch.size();
    }

    void scanOne(DocumentFile file) {
        ScanResult result = clamAv.scan(storage.get(file.getObjectKey()));
        String sourceKey = file.getObjectKey();
        if (result.infected()) {
            String quarantineKey = QUARANTINE_PREFIX + file.getId();
            storage.copy(sourceKey, quarantineKey);
            storage.remove(sourceKey);
            file.markInfected(quarantineKey);
            log.warn("Tệp {} nhiễm mã độc ({}), đã cách ly", file.getId(), result.signature());
        } else {
            String finalKey = "documents/" + file.getDocumentId() + "/v" + file.getVersion() + "/" + file.getId();
            storage.copy(sourceKey, finalKey);
            storage.remove(sourceKey);
            file.markClean(finalKey);
        }
        files.save(file);
    }
}
