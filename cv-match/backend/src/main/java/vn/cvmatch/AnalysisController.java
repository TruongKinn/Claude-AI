package vn.cvmatch;

import java.io.IOException;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class AnalysisController {
    private final AnalysisService service;

    public AnalysisController(AnalysisService service) {
        this.service = service;
    }

    @PostMapping("/api/analyses")
    AnalysisService.Analysis analyze(@RequestParam("cv") MultipartFile cv, @RequestParam("jd") String jd)
            throws IOException {
        return service.analyze(cv.getBytes(), jd);
    }
}
