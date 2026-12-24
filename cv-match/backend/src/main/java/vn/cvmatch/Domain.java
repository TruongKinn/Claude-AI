package vn.cvmatch;

public final class Domain {
    private Domain() {}

    public enum Importance { MUST, NICE }

    public enum Status { MET, UNPROVEN, MISSING }

    public record Requirement(String skill, Importance importance, String jdQuote) {}

    public record Evidence(String skill, boolean present, String cvQuote) {}

    public record SkillResult(String skill, Importance importance, Status status, String jdQuote, String cvQuote) {}
}
