package at.energieagent.austria;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Fixed synthetic scopes only. These identifiers are not provider credentials. */
public enum ExampleScenario {
    WIEN("wienernetze", "Wiener Netze", 0x45414831,
        "example-consumption-history-v1.enc", "energie-example-history-v1",
        "AT0010001010012345678901234567890", "AT0010001010012345678901234567891"),
    NETZ_NOE("netz-noe", "Netz Niederösterreich", 0x45414832,
        "example-netz-noe-consumption-history-v1.enc", "energie-example-netz-noe-history-v1",
        "AT9999980000000000000000000000001");

    private final String id, label, file, alias;
    private final int jobId;
    private final List<String> meters;
    ExampleScenario(String id, String label, int jobId, String file, String alias, String... meters) {
        this.id=id;this.label=label;this.jobId=jobId;this.file=file;this.alias=alias;
        this.meters=Collections.unmodifiableList(Arrays.asList(meters.clone()));
    }
    public String id() { return id; }
    public String label() { return label; }
    public List<String> meters() { return meters; }
    public boolean accepts(String meter) { return meter != null && meters.contains(meter); }
    public int jobId() { return jobId; }
    String fileName() { return file; }
    String keyAlias() { return alias; }
    public static ExampleScenario forId(String id) {
        for (ExampleScenario value : values()) if (value.id.equals(id)) return value;
        throw new IllegalArgumentException("unknown-example-scenario");
    }
    public static ExampleScenario forMeter(String meter) {
        for (ExampleScenario value : values()) if (value.accepts(meter)) return value;
        throw new IllegalArgumentException("unknown-example-meter");
    }
    public static ExampleScenario forJobId(int jobId) {
        for (ExampleScenario value : values()) if (value.jobId == jobId) return value;
        throw new IllegalArgumentException("unknown-example-job");
    }
}
