package vn.cvmatch;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** Ứng dụng đầy đủ với PGVector thật và model embedding giả (không tải model). */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@SpringBootTest(properties = "spring.ai.model.embedding=none")
@Import(TestInfra.class)
@interface IntegrationTest {}
