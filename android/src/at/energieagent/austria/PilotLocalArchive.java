package at.energieagent.austria;

import android.app.job.JobScheduler;
import android.content.Context;
import java.io.File;
import java.nio.file.Files;
import java.security.KeyStore;
import java.util.Map;

/** Offline owned-device history access. No provider-policy check, login decode,
 * credential read, network or Source; exactly the private pilot's history slot. */
final class PilotLocalArchive implements AutoCloseable {
    private final PilotArchiveCore core;
    PilotLocalArchive(Context context)throws Exception {
        if(context==null||!"at.energieagent.austria.pilot".equals(context.getPackageName()))throw new PilotHistory.Failure("archive-private-package-required");
        Context app=context.getApplicationContext();String profile=PilotConnectionPolicy.HISTORY_PROFILE;
        core=new PilotArchiveCore(profile,PilotHistoryStorage.open(app,profile),()->requireFresh(app,profile),System::currentTimeMillis,30);
    }
    Map<String,Object> snapshot()throws Exception{return core.snapshot();}
    long validUntil(Map<String,Object> portable)throws Exception{return core.validUntil(portable);}
    PilotArchiveCore.Plan plan(Map<String,Object> portable)throws Exception{return core.plan(portable);}
    PilotHistory.State restore(PilotArchiveCore.Plan plan,String confirmedFullMeter,boolean confirmed)throws Exception{return core.restore(plan,confirmedFullMeter,confirmed);}
    @Override public void close(){core.close();}
    private static void requireFresh(Context context,String profile)throws Exception {
        // Android may supply a legitimate system ancestor alias, e.g.
        // /data/user/0 -> /data/data. Resolve that trusted base once; comparing
        // its uncanonicalized children to canonical files rejects an empty app.
        // The no-backup directory itself must still be a real private leaf.
        File supplied=context.getNoBackupFilesDir();
        if(supplied==null||Files.isSymbolicLink(supplied.toPath())||!Files.isDirectory(supplied.toPath(),java.nio.file.LinkOption.NOFOLLOW_LINKS))throw new PilotHistory.Failure("archive-target-unavailable");
        File parent=supplied.getCanonicalFile(),data=new File(context.getApplicationInfo().dataDir).getCanonicalFile();
        if(!Files.isDirectory(parent.toPath(),java.nio.file.LinkOption.NOFOLLOW_LINKS)||Files.isSymbolicLink(parent.toPath())||!Files.isDirectory(data.toPath(),java.nio.file.LinkOption.NOFOLLOW_LINKS)||!data.equals(parent.getParentFile()))throw new PilotHistory.Failure("archive-target-unavailable");
        for(String file:new String[]{"wienernetze-individual-login-v1.enc","wienernetze-pilot-history-v1-"+profile+".enc"})for(String suffix:new String[]{"",".bak",".new"}){
            File value=new File(parent,file+suffix);if(!parent.equals(value.getAbsoluteFile().getParentFile())||Files.isSymbolicLink(value.toPath())||Files.exists(value.toPath(),java.nio.file.LinkOption.NOFOLLOW_LINKS)||!value.getCanonicalFile().equals(value.getAbsoluteFile()))throw new PilotHistory.Failure("archive-target-not-empty");
        }
        // Existence checks only; no key material or login fields are opened.
        KeyStore keys=KeyStore.getInstance("AndroidKeyStore");keys.load(null);
        if(keys.containsAlias("energie-wienernetze-pilot-individual-login-v1")||keys.containsAlias("energie-wn-pilot-history-v1-"+profile))throw new PilotHistory.Failure("archive-target-not-empty");
        JobScheduler scheduler=context.getSystemService(JobScheduler.class);if(scheduler==null||scheduler.getPendingJob(PilotHistoryScheduler.JOB_ID)!=null)throw new PilotHistory.Failure("archive-target-not-empty");
    }
}
