package at.energieagent.austria;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Synthetic history capability tests. No Android, scheduler, disk, credentials or provider. */
public final class WienerNetzeHistorySessionTest {
    static int passed;
    static final String A="AT0010001010012345678901234567890", B="AT0010001010012345678901234567891";
    interface Test { void run() throws Exception; }
    static void check(boolean b) { if(!b)throw new AssertionError("history-session-contract"); }
    static void test(String n,Test t)throws Exception {t.run();passed++;System.out.println("PASS "+n);}
    static void error(Map<String,Object> r,String code){check(Boolean.FALSE.equals(r.get("ok"))&&code.equals(r.get("code"))&&r.size()==2);}
    static final class Source implements WienerNetzeSession.Transport {
        public Object meters(){Map<String,Object> a=new LinkedHashMap<>(),b=new LinkedHashMap<>();a.put("zaehlpunktnummer",A);b.put("zaehlpunktnummer",B);return Arrays.asList(a,b);}
        public Object values(String meter,LocalDate d){Map<String,Object> x=new LinkedHashMap<>();x.put("zaehlpunkt",meter);x.put("zaehlwerke",Collections.emptyList());return x;}
        public void cancel(){}
    }
    static class History implements WienerNetzeSession.History {
        int calls,accepts,oneoffs;boolean enabled,stored;String fail;CountDownLatch entered,release;
        void action()throws Exception {calls++;if(entered!=null){entered.countDown();check(release.await(5,TimeUnit.SECONDS));}if(fail!=null)throw new WienerNetzeSession.HistoryFailure(fail);}
        public Map<String,Object> snapshot(String meter)throws Exception {action();Map<String,Object> m=new LinkedHashMap<>();m.put("state",enabled||stored?"ready":"absent");m.put("enabled",enabled);m.put("retentionDays",30);m.put("lastAttemptAt",null);m.put("lastSuccessAt",null);m.put("status",enabled?"waiting":stored?"paused":"never");m.put("pairs",Collections.emptyList());return m;}
        public void enable(String meter)throws Exception {action();enabled=true;stored=true;}
        public void storeOnce(String meter)throws Exception {action();stored=true;oneoffs++;}
        public void pause(String meter)throws Exception {action();enabled=false;}
        public void clear()throws Exception {action();enabled=false;stored=false;}
        public void acceptPair(String meter,Map<String,Object> pair)throws Exception {action();check(pair.size()==2&&pair.containsKey("day")&&pair.containsKey("referenceDay"));accepts++;}
        public void acceptPair(String meter,Map<String,Object> pair,WienerNetzeSession.HistoryCancellation scope)throws Exception {
            action(); if(scope.cancelled())throw new WienerNetzeSession.HistoryFailure("history-storage-unavailable");
            check(pair.size()==2&&pair.containsKey("day")&&pair.containsKey("referenceDay"));accepts++;
        }
    }
    static WienerNetzeSession session(History h){return new WienerNetzeSession(()->Instant.parse("2026-12-05T12:00:00Z").toEpochMilli(),new Source(),null,h);}
    static String begin(WienerNetzeSession s){return (String)s.beginExample().get("session");}
    static String ready(WienerNetzeSession s){String t=begin(s);check(Boolean.TRUE.equals(s.confirmExample(t,A,true).get("ok")));return t;}
    public static void main(String[] args)throws Exception {
        test("one-off requires current bound consent, retains daily authority and returns only scoped metadata",()->{
            History h=new History();WienerNetzeSession s=session(h);
            try{error(s.storeHistoryOnceExample("bad",true),"session-required");String t=begin(s);
                error(s.storeHistoryOnceExample(t,true),"confirmation-required");s.confirmExample(t,A,true);
                error(s.storeHistoryOnceExample(t,false),"confirmation-required");check(h.calls==0);
                Map<String,Object> r=s.storeHistoryOnceExample(t,true);
                check(Boolean.TRUE.equals(r.get("ok"))&&A.equals(r.get("meterId"))&&h.oneoffs==1&&!h.enabled&&h.stored);
                check(r.keySet().equals(new HashSet<>(Arrays.asList("ok","mode","session","meterId","history"))));
                s.enableHistoryExample(t,true);s.storeHistoryOnceExample(t,true);check(h.enabled&&h.oneoffs==2);
                h.fail="history-mismatch";error(s.storeHistoryOnceExample(t,true),"history-mismatch");check(h.oneoffs==2);
                s.disconnectExample(t);error(s.storeHistoryOnceExample(t,true),"session-required");
            }finally{s.close();}
        });
        test("one-off missing native implementation fails closed instead of enabling a legacy history",()->{
            History h=new History(){@Override public void storeOnce(String meter)throws Exception{throw new WienerNetzeSession.HistoryFailure("history-storage-unavailable");}};
            WienerNetzeSession s=session(h);try{String t=ready(s);error(s.storeHistoryOnceExample(t,true),"history-storage-unavailable");check(!h.enabled&&!h.stored&&h.oneoffs==0);}finally{s.close();}
        });
        test("revoking a waiting one-off scope prevents a new write and stale success",()->{
            CountDownLatch oneoffEntered=new CountDownLatch(1),oneoffRelease=new CountDownLatch(1);
            History h=new History(){@Override public void storeOnce(String meter,WienerNetzeSession.HistoryCancellation scope)throws Exception{
                oneoffEntered.countDown();check(oneoffRelease.await(5,TimeUnit.SECONDS));
                if(scope.cancelled())throw new WienerNetzeSession.HistoryFailure("history-storage-unavailable");stored=true;oneoffs++;
            }};
            WienerNetzeSession s=session(h);String t=ready(s);AtomicReference<Map<String,Object>> late=new AtomicReference<>();
            Thread worker=new Thread(()->late.set(s.storeHistoryOnceExample(t,true)));worker.start();
            try{check(oneoffEntered.await(5,TimeUnit.SECONDS));s.close();oneoffRelease.countDown();worker.join(5000);
                check(!worker.isAlive()&&!h.stored&&!h.enabled&&h.oneoffs==0);error(late.get(),"request-cancelled");
            }finally{oneoffRelease.countDown();worker.join(5000);s.close();}
        });
        test("history requires current session, selected meter and explicit mutation consent",()->{History h=new History();WienerNetzeSession s=session(h);try{error(s.historySnapshotExample("bad"),"session-required");String t=begin(s);error(s.enableHistoryExample(t,true),"confirmation-required");s.confirmExample(t,A,true);error(s.enableHistoryExample(t,false),"confirmation-required");check(h.calls==0);}finally{s.close();}});
        test("only bound history metadata crosses the session capability",()->{History h=new History();WienerNetzeSession s=session(h);try{String t=ready(s);Map<String,Object> r=s.enableHistoryExample(t,true);check(r.keySet().equals(new HashSet<>(Arrays.asList("ok","mode","session","meterId","history")))&&A.equals(r.get("meterId"))&&h.enabled);s.pauseHistoryExample(t,true);check(!h.enabled);s.clearHistoryExample(t,true);}finally{s.close();}});
        test("on demand validated pair is passed once and storage failure does not return success",()->{History h=new History();WienerNetzeSession s=session(h);try{String t=ready(s);check(Boolean.TRUE.equals(s.readDayExample(t,"2026-12-04").get("ok"))&&h.accepts==1);h.fail="history-storage-unavailable";error(s.readDayExample(t,"2026-12-04"),"history-storage-unavailable");}finally{s.close();}});
        test("only fixed history error codes leave the boundary",()->{History h=new History();WienerNetzeSession s=session(h);try{String t=ready(s);for(String c:Arrays.asList("history-mismatch","history-schedule-unavailable","history-storage-unavailable")){h.fail=c;error(s.enableHistoryExample(t,true),c);}h.fail="PRIVATE-PATH-AND-SECRET";error(s.historySnapshotExample(t),"history-storage-unavailable");}finally{s.close();}});
        test("Activity close does not pause or erase explicitly persisted history",()->{History h=new History();WienerNetzeSession s=session(h);String t=ready(s);s.enableHistoryExample(t,true);int before=h.calls;s.close();check(h.enabled&&h.calls==before);error(s.pauseHistoryExample(t,true),"session-required");});
        test("inflight history operation holds physical slot and old owner cannot publish success",()->{History h=new History();h.entered=new CountDownLatch(1);h.release=new CountDownLatch(1);WienerNetzeSession s=session(h);String t=ready(s);AtomicReference<Map<String,Object>> late=new AtomicReference<>();Thread th=new Thread(()->late.set(s.enableHistoryExample(t,true)));th.start();try{check(h.entered.await(5,TimeUnit.SECONDS));s.close();WienerNetzeSession n=session(new History());try{error(n.beginExample(),"read-in-progress");h.release.countDown();th.join(5000);check(!th.isAlive());error(late.get(),"request-cancelled");check(Boolean.TRUE.equals(n.beginExample().get("ok")));}finally{n.close();}}finally{h.release.countDown();th.join(5000);s.close();}});
        test("background fake pair does not replace foreground owner and respects Vienna DST",()->{WienerNetzeSession s=session(new History());try{String t=ready(s);Map<String,Object> p=WienerNetzeSession.examplePair(A,LocalDate.parse("2026-03-29"));check(((Number)((Map<?,?>)p.get("day")).get("expectedIntervals")).intValue()==92);p=WienerNetzeSession.examplePair(A,LocalDate.parse("2026-10-25"));check(((Number)((Map<?,?>)p.get("day")).get("expectedIntervals")).intValue()==100);check(Boolean.TRUE.equals(s.historySnapshotExample(t).get("ok")));}finally{s.close();}});
        test("legacy session without history capability does not enable persistence",()->{WienerNetzeSession s=new WienerNetzeSession(()->Instant.parse("2026-12-05T12:00:00Z").toEpochMilli(),new Source());try{String t=ready(s);error(s.enableHistoryExample(t,true),"history-storage-unavailable");check(Boolean.TRUE.equals(s.readDayExample(t,"2026-12-04").get("ok")));}finally{s.close();}});
        test("one calendar date has the same invented values in primary and reference roles",()->{LocalDate d=LocalDate.parse("2026-11-25");Map<String,Object> primary=WienerNetzeSession.examplePair(A,d),later=WienerNetzeSession.examplePair(A,d.plusDays(7));check(primary.get("day").equals(later.get("referenceDay")));});
        test("a revoked scope prevents an enable still waiting before its commit", () -> {
            CountDownLatch waitingEntered = new CountDownLatch(1), allowCommit = new CountDownLatch(1);
            History h = new History() {
                @Override public void enable(String meter, WienerNetzeSession.HistoryCancellation scope) throws Exception {
                    waitingEntered.countDown();
                    check(allowCommit.await(5, TimeUnit.SECONDS));
                    if (scope.cancelled()) throw new WienerNetzeSession.HistoryFailure("history-storage-unavailable");
                    enabled = true;
                }
            };
            WienerNetzeSession s = session(h); String token = ready(s);
            AtomicReference<Map<String,Object>> late = new AtomicReference<>();
            Thread th = new Thread(() -> late.set(s.enableHistoryExample(token, true))); th.start();
            try {
                check(waitingEntered.await(5, TimeUnit.SECONDS)); s.close(); allowCommit.countDown(); th.join(5000);
                check(!th.isAlive() && !h.enabled); error(late.get(), "request-cancelled");
            } finally { allowCommit.countDown(); th.join(5000); s.close(); }
        });
        test("late foreground response cannot write after owner closes during history load", () -> {
            History h=new History(); WienerNetzeSession s=session(h); String token=ready(s);
            h.entered=new CountDownLatch(1);h.release=new CountDownLatch(1);
            AtomicReference<Map<String,Object>> late=new AtomicReference<>();
            Thread worker=new Thread(()->late.set(s.readDayExample(token,"2026-12-04")));worker.start();
            try {check(h.entered.await(5,TimeUnit.SECONDS));s.close();h.release.countDown();worker.join(5000);
                check(!worker.isAlive()&&h.accepts==0);error(late.get(),"request-cancelled");
            }finally{h.release.countDown();worker.join(5000);s.close();}
        });
        test("legacy unscoped history capability fails closed without invoking its write", () -> {
            final int[] writes={0};
            WienerNetzeSession.History legacy=new WienerNetzeSession.History(){
                public Map<String,Object> snapshot(String m){return Collections.emptyMap();}
                public void enable(String m){}public void pause(String m){}public void clear(){}
                public void acceptPair(String m,Map<String,Object> pair){writes[0]++;}
            };
            WienerNetzeSession s=new WienerNetzeSession(()->Instant.parse("2026-12-05T12:00:00Z").toEpochMilli(),new Source(),null,legacy);
            try {String token=ready(s);error(s.readDayExample(token,"2026-12-04"),"history-storage-unavailable");check(writes[0]==0);}
            finally{s.close();}
        });
        System.out.println(passed+" history session boundary host-JVM tests passed.");
    }
}
