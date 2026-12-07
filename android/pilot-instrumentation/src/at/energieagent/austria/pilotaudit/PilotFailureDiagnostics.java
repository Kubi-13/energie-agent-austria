package at.energieagent.austria.pilotaudit;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.Arrays;

/** Fixed diagnostic labels only. Never returns an exception message, stack,
 * filesystem path, credential, meter, recovery code or arbitrary error code. */
final class PilotFailureDiagnostics {
    private PilotFailureDiagnostics(){}
    private static Throwable unwrap(Throwable error){for(int i=0;i<2&&error instanceof InvocationTargetException;i++){Throwable cause=((InvocationTargetException)error).getTargetException();if(cause==null)break;error=cause;}return error;}
    static String kind(Throwable value){
        Throwable error=unwrap(value);if(error==null)return "unclassified";
        if("at.energieagent.austria.PilotHistory$Failure".equals(error.getClass().getName()))return "native-history";
        if(error instanceof NoSuchMethodException)return "reflection-method";
        if(error instanceof NoSuchFieldException)return "reflection-field";
        if(error instanceof IllegalAccessException)return "reflection-access";
        if(error instanceof ClassCastException)return "type-mismatch";
        if(error instanceof NullPointerException)return "missing-object";
        if(error instanceof IllegalArgumentException)return "invalid-argument";
        if(error instanceof SecurityException)return "security-denied";
        if(error instanceof LinkageError)return "linkage";
        return "unclassified";
    }
    static String nativeCode(Throwable value){
        Throwable error=unwrap(value);
        if(error==null||!"at.energieagent.austria.PilotHistory$Failure".equals(error.getClass().getName()))return null;
        try{
            Method method=error.getClass().getDeclaredMethod("code");method.setAccessible(true);Object code=method.invoke(error);
            return Arrays.asList("archive-target-not-empty","archive-plan-changed","archive-expired-values","archive-future-values","archive-no-values","archive-cancelled","archive-target-busy","archive-private-package-required","archive-target-unavailable","invalid-history-data","history-storage-unavailable","clock-error","confirmation-required","archive-wrong-confirmation","archive-restore-unconfirmed").contains(code)?(String)code:null;
        }catch(Exception ignored){return null;}
    }
}
