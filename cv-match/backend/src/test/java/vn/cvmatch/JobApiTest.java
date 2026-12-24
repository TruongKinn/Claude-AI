package vn.cvmatch;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@IntegrationTest
@AutoConfigureMockMvc
class JobApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;

    @BeforeEach void clean() {
        jdbc.sql("delete from job_posting").update();
        jdbc.sql("delete from vector_store").update();
    }

    private ResultActions create(String title, String content) throws Exception {
        return mvc.perform(post("/api/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"" + title + "\",\"content\":\"" + content + "\"}"));
    }

    private String idOf(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
    }

    private int chunks() {
        return jdbc.sql("select count(*) from vector_store").query(Integer.class).single();
    }

    @Test void savesAndListsJob() throws Exception {
        create("Backend", "Need Java").andExpect(status().isOk());
        mvc.perform(get("/api/jobs")).andExpect(jsonPath("$[0].title").value("Backend"));
    }

    @Test void rejectsBlankOrOver20000() throws Exception {
        create(" ", "x").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("JD_INVALID"));
        create("t", "a".repeat(20_001)).andExpect(status().isBadRequest());
    }

    @Test void deleteRemovesJobAndChunks() throws Exception {
        var id = idOf(create("Backend", "Need Java"));
        org.assertj.core.api.Assertions.assertThat(chunks()).isEqualTo(1);
        mvc.perform(delete("/api/jobs/" + id)).andExpect(status().isNoContent());
        mvc.perform(get("/api/jobs")).andExpect(jsonPath("$.length()").value(0));
        org.assertj.core.api.Assertions.assertThat(chunks()).isZero();
    }

    @Test void deleteUnknownIs404() throws Exception {
        mvc.perform(delete("/api/jobs/" + UUID.randomUUID())).andExpect(status().isNotFound());
    }

    @Test void sameContentTwiceReturnsExisting() throws Exception {
        var first = idOf(create("A", "Need Java"));
        org.assertj.core.api.Assertions.assertThat(idOf(create("B", "Need Java"))).isEqualTo(first);
        org.assertj.core.api.Assertions.assertThat(chunks()).isEqualTo(1);
    }
}
