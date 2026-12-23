package vn.cvmatch;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/jobs")
public class JobController {
    public record NewJob(String title, String content) {}

    private final JobRepository jobs;
    private final JobIndex index;

    public JobController(JobRepository jobs, JobIndex index) {
        this.jobs = jobs;
        this.index = index;
    }

    @PostMapping
    @Transactional
    public JobPosting create(@RequestBody NewJob job) {
        if (job.title() == null || job.title().isBlank() || job.title().length() > 200
                || job.content() == null || job.content().isBlank()
                || job.content().length() > AnalysisService.MAX_JD) {
            throw new ApiException(400, "JD_INVALID",
                    "Cần tiêu đề (tối đa 200 ký tự) và nội dung tin (tối đa 20.000 ký tự).");
        }
        var hash = sha256(job.content().strip());
        var posting = new JobPosting(UUID.randomUUID(), job.title().strip(), job.content().strip(), Instant.now());
        if (!jobs.insert(posting, hash)) {
            return jobs.findByHash(hash).orElseThrow();
        }
        index.add(posting);
        return posting;
    }

    @GetMapping
    public List<JobPosting> list() {
        return jobs.findAll();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable UUID id) {
        if (!jobs.delete(id)) {
            throw new ApiException(404, "JOB_NOT_FOUND", "Không tìm thấy tin.");
        }
        index.remove(id);
    }

    private static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
