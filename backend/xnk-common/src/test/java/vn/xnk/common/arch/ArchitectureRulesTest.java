package vn.xnk.common.arch;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.Repository;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RestController;
import vn.xnk.common.outbox.OutboxRepository;
import vn.xnk.common.security.ScopedRepository;

/** Ranh giới kiến trúc (R8, plan.md mục 6): controller không gọi repository, thư viện không import service. */
@AnalyzeClasses(packages = "vn.xnk.common", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureRulesTest {

    @ArchTest
    static final ArchRule controllersDoNotDependOnRepositories = noClasses()
            .that().areAnnotatedWith(RestController.class).or().areAnnotatedWith(Controller.class)
            .should().dependOnClassesThat().areAssignableTo(Repository.class)
            .allowEmptyShould(true);

    @ArchTest
    static final ArchRule libraryDoesNotImportServices = noClasses()
            .that().resideInAPackage("vn.xnk.common..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    "vn.xnk.master..", "vn.xnk.trade..", "vn.xnk.logistics..", "vn.xnk.finance..", "vn.xnk.platform..");

    /**
     * Repository nghiệp vụ phải kế thừa {@link ScopedRepository} để mọi truy vấn đi qua AccessContext (R8).
     * Chỉ repository hạ tầng (outbox) được miễn. Quy tắc này cũng cần áp dụng ở từng service.
     */
    @ArchTest
    static final ArchRule businessRepositoriesAreScoped = classes()
            .that().areAssignableTo(JpaRepository.class)
            .and().doNotBelongToAnyOf(OutboxRepository.class)
            .should().beAssignableTo(ScopedRepository.class)
            .allowEmptyShould(true);
}
