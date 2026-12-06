package at.energieagent.austria;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class MeterDocumentsImportTest {
    private static int passed;
    private interface Checked { void run() throws Exception; }
    private static void test(String name, Checked action) throws Exception { action.run();passed++;System.out.println("PASS " + name); }
    private static void require(boolean value) { if (!value) throw new AssertionError("Expected invariant"); }
    private static void fails(Checked action) throws Exception {
        try { action.run();throw new AssertionError("Expected rejection"); } catch (IOException expected) { /* expected */ }
    }
    private static String hash(char ch) { char[] bytes = new char[64];Arrays.fill(bytes,ch);return new String(bytes); }
    private static MeterDocumentsImport.Entry entry(char hash) throws Exception { return new MeterDocumentsImport.Entry(hash(hash), "payload-" + hash); }
    private static byte[] jpeg(boolean metadata) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();out.write(new byte[]{(byte)255,(byte)216});
        if (metadata) out.write(new byte[]{(byte)255,(byte)225,0,6,'G','P','S','!'});
        out.write(new byte[]{(byte)255,(byte)192,0,17,8,0,1,0,1,3,1,17,0,2,17,0,3,17,0});
        out.write(new byte[]{(byte)255,(byte)218,0,12,3,1,0,2,0,3,0,0,63,0});
        out.write(new byte[]{17,(byte)255,0,18,(byte)255,(byte)208,19,(byte)255,(byte)217});return out.toByteArray();
    }
    private static final class FakeIO implements MeterDocumentsImport.IO {
        final Map<String,String> records = new HashMap<>();final List<String> created = new ArrayList<>();int failAt = -1;boolean failDelete;
        FakeIO() { records.put("existing", "existing-ciphertext"); }
        @Override public void add(String id, String payload) throws Exception {
            require(MeterDocumentsPolicy.id(id));require(!records.containsKey(id));created.add(id);records.put(id,payload);
            if (created.size() == failAt) throw new IOException("write-not-verified");
        }
        @Override public void removeNew(String id) throws Exception {
            require(created.contains(id));if (failDelete) throw new IOException("delete-failed");records.remove(id);
        }
    }
    public static void main(String[] args) throws Exception {
        test("photo import plan appends only unseen content and includes deduplication in its summary", () -> {
            MeterDocumentsImport.Plan plan = MeterDocumentsImport.plan(Collections.singletonList(hash('a')),Arrays.asList(entry('a'),entry('b'),entry('b')));
            require(plan.additions.size() == 1 && plan.skipped == 2 && plan.total == 2);
            FakeIO disk = new FakeIO();MeterDocumentsImport.append(plan,disk,()->{});
            require(disk.records.size() == 2 && "existing-ciphertext".equals(disk.records.get("existing")));
        });
        test("photo capacity and malformed revisions reject before a write plan is returned", () -> {
            fails(()->MeterDocumentsImport.plan(Collections.nCopies(20,hash('a')),Collections.singletonList(entry('b'))));
            fails(()->MeterDocumentsImport.plan(Collections.emptyList(),Collections.nCopies(21,entry('a'))));
            fails(()->new MeterDocumentsImport.Entry("../private", "payload"));
            require(MeterDocumentsPolicy.revision(hash('a')) && !MeterDocumentsPolicy.revision(hash('A')) && !MeterDocumentsPolicy.revision(""));
        });
        test("an interrupted partial encrypted write is rolled back without touching existing records", () -> {
            FakeIO disk = new FakeIO();disk.failAt=2;
            MeterDocumentsImport.Plan plan = MeterDocumentsImport.plan(Collections.singletonList(hash('a')),Arrays.asList(entry('b'),entry('c'),entry('d')));
            fails(()->MeterDocumentsImport.append(plan,disk,()->{}));
            require(disk.records.size() == 1 && "existing-ciphertext".equals(disk.records.get("existing")));
        });
        test("cancellation between photo writes removes only this import's new records", () -> {
            FakeIO disk = new FakeIO();int[] checks={0};
            MeterDocumentsImport.Plan plan = MeterDocumentsImport.plan(Collections.singletonList(hash('a')),Arrays.asList(entry('b'),entry('c')));
            fails(()->MeterDocumentsImport.append(plan,disk,()->{if(++checks[0] == 2)throw new IOException("cancelled");}));
            require(disk.created.size() == 1 && disk.records.size() == 1);
        });
        test("rollback errors remain errors and an interrupted import can be retried by content", () -> {
            FakeIO disk = new FakeIO();disk.failAt=1;disk.failDelete=true;
            MeterDocumentsImport.Plan plan = MeterDocumentsImport.plan(Collections.singletonList(hash('a')),Arrays.asList(entry('b'),entry('c')));
            try {MeterDocumentsImport.append(plan,disk,()->{});throw new AssertionError("Expected failure");}
            catch(IOException expected){require(expected.getSuppressed().length == 1);}
            require(disk.records.size() == 2);
            MeterDocumentsImport.Plan retry = MeterDocumentsImport.plan(Arrays.asList(hash('a'),hash('b')),Arrays.asList(entry('b'),entry('c')));
            require(retry.additions.size() == 1 && retry.skipped == 1 && retry.total == 3);
        });
        test("portable JPEG removes metadata while preserving compressed pixels and stable content", () -> {
            byte[] cleaned = MeterDocumentsPolicy.archiveJpeg(jpeg(true));
            require(Arrays.equals(cleaned,jpeg(false)));require(Arrays.equals(cleaned,MeterDocumentsPolicy.archiveJpeg(cleaned)));
        });
        test("portable JPEG rejects trailing data, missing ends, malformed segments and oversized dimensions", () -> {
            byte[] valid=jpeg(false),trailing=Arrays.copyOf(valid,valid.length+1),truncated=Arrays.copyOf(valid,valid.length-1);
            fails(()->MeterDocumentsPolicy.archiveJpeg(trailing));fails(()->MeterDocumentsPolicy.archiveJpeg(truncated));
            byte[] size=valid.clone();size[7]=7;size[8]=0;fails(()->MeterDocumentsPolicy.archiveJpeg(size));
            byte[] broken=valid.clone();broken[5]=0;fails(()->MeterDocumentsPolicy.archiveJpeg(broken));
            fails(()->MeterDocumentsPolicy.archiveJpeg(new byte[]{(byte)255,(byte)216,(byte)255,(byte)217}));
        });
        System.out.println(passed + " photo import host-JVM tests passed; no Android runtime or device test was run.");
    }
}
