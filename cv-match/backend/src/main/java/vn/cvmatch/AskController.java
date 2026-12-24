package vn.cvmatch;

import java.io.IOException;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class AskController {
    private final AskService service;

    public AskController(AskService service) {
        this.service = service;
    }

    @PostMapping("/api/ask")
    AskService.Answer ask(@RequestParam("question") String question,
            @RequestParam(value = "cv", required = false) MultipartFile cv) throws IOException {
        return service.ask(question, cv == null ? null : cv.getBytes());
    }
}
