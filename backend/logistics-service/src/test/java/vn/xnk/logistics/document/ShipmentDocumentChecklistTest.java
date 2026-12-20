package vn.xnk.logistics.document;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.DocInput;
import vn.xnk.logistics.document.ShipmentDocumentChecklist.Result;
import vn.xnk.logistics.shipment.ShipmentMode;
import vn.xnk.logistics.shipment.ShipmentStatus;

class ShipmentDocumentChecklistTest {

    private static DocInput d(DocumentType t, DocumentStatus s, String no) {
        return new DocInput(t, s, no);
    }

    private static List<String> codes(Result r) {
        return r.issues().stream().map(i -> i.code() + ":" + i.type()).toList();
    }

    @Test
    void seaShipmentWithoutDocumentsIsNotReady() {
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.BOOKED, List.of());
        assertThat(r.ready()).isFalse();
        assertThat(codes(r)).contains("REQUIRED_MISSING:COMMERCIAL_INVOICE", "REQUIRED_MISSING:PACKING_LIST",
                "REQUIRED_MISSING:BILL_OF_LADING", "OPTIONAL_MISSING:CERTIFICATE_OF_ORIGIN");
    }

    @Test
    void airShipmentNeedsAirWaybillNotBillOfLading() {
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.AIR, ShipmentStatus.BOOKED, List.of());
        assertThat(codes(r)).contains("REQUIRED_MISSING:AIR_WAYBILL").doesNotContain("REQUIRED_MISSING:BILL_OF_LADING");
    }

    @Test
    void readyWhenRequiredApprovedEvenWithoutOrigin() {
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.IN_TRANSIT, List.of(
                d(DocumentType.COMMERCIAL_INVOICE, DocumentStatus.APPROVED, "CI1"),
                d(DocumentType.PACKING_LIST, DocumentStatus.APPROVED, "PL1"),
                d(DocumentType.BILL_OF_LADING, DocumentStatus.APPROVED, "bl1")));
        assertThat(r.ready()).isTrue();
        assertThat(codes(r)).containsExactly("OPTIONAL_MISSING:CERTIFICATE_OF_ORIGIN");
    }

    @Test
    void submittedIsNotEnoughAndSupersededIsIgnored() {
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.BOOKED, List.of(
                d(DocumentType.COMMERCIAL_INVOICE, DocumentStatus.SUBMITTED, "CI1"),
                d(DocumentType.PACKING_LIST, DocumentStatus.SUPERSEDED, "PL0"),
                d(DocumentType.PACKING_LIST, DocumentStatus.APPROVED, "PL1"),
                d(DocumentType.BILL_OF_LADING, DocumentStatus.APPROVED, "BL1")));
        assertThat(r.ready()).isFalse();
        assertThat(codes(r)).contains("REQUIRED_NOT_APPROVED:COMMERCIAL_INVOICE")
                .doesNotContain("REQUIRED_MISSING:PACKING_LIST", "REQUIRED_NOT_APPROVED:PACKING_LIST");
    }

    @Test
    void customsDeclarationRequiredFromClearanceOn() {
        List<DocInput> docs = List.of(
                d(DocumentType.COMMERCIAL_INVOICE, DocumentStatus.APPROVED, "CI1"),
                d(DocumentType.PACKING_LIST, DocumentStatus.APPROVED, "PL1"),
                d(DocumentType.BILL_OF_LADING, DocumentStatus.APPROVED, "BL1"));
        assertThat(ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.ARRIVED, docs).ready()).isTrue();
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.CUSTOMS_CLEARANCE, docs);
        assertThat(r.ready()).isFalse();
        assertThat(codes(r)).contains("REQUIRED_MISSING:CUSTOMS_DECLARATION");
    }

    @Test
    void customsOverrideRequiresDeclarationBeforeClearance() {
        List<DocInput> docs = List.of(
                d(DocumentType.COMMERCIAL_INVOICE, DocumentStatus.APPROVED, "CI1"),
                d(DocumentType.PACKING_LIST, DocumentStatus.APPROVED, "PL1"),
                d(DocumentType.BILL_OF_LADING, DocumentStatus.APPROVED, "BL1"));
        Result r = ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.PLANNED, docs, true);
        assertThat(r.ready()).isFalse();
        assertThat(codes(r)).contains("REQUIRED_MISSING:CUSTOMS_DECLARATION");
        assertThat(ShipmentDocumentChecklist.evaluate(ShipmentMode.SEA, ShipmentStatus.PLANNED, docs, false).ready())
                .isTrue();
    }
}
