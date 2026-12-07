package at.energieagent.austria;

import java.io.Closeable;
import java.io.IOException;

/** Operation-bound file acquisition. Cancellation is registered BEFORE the OS
 * opens the document. A resource arriving late is closed and never published. */
final class PilotArchiveLease {
    interface Current{boolean current();}
    interface Closing{void close(Closeable stream,Runnable cancelOpening);}
    private final Current current;private final Closing closing;
    private boolean ended;private Closeable stream;private Runnable cancelOpening;
    PilotArchiveLease(Current current,Closing closing){if(current==null||closing==null)throw new IllegalArgumentException();this.current=current;this.closing=closing;}
    void opening(Runnable cancel)throws IOException{synchronized(this){if(ended||!current.current())throw new IOException("archive-cancelled");cancelOpening=cancel;}}
    void acquired(Closeable value)throws IOException{
        if(value==null)throw new IOException("archive-file-unavailable");boolean accepted;synchronized(this){accepted=!ended&&stream==null&&current.current();if(accepted)stream=value;}
        if(!accepted){closing.close(value,null);throw new IOException("archive-cancelled");}
    }
    synchronized void finished(Closeable value){if(stream!=value)return;stream=null;cancelOpening=null;ended=true;}
    void cancel(){Closeable value;Runnable cancel;synchronized(this){if(ended)return;ended=true;value=stream;stream=null;cancel=cancelOpening;cancelOpening=null;}closing.close(value,cancel);}
}
