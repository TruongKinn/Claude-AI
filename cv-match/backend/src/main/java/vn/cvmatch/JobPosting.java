package vn.cvmatch;

import java.time.Instant;
import java.util.UUID;

public record JobPosting(UUID id, String title, String content, Instant createdAt) {}
