package at.energieagent.austria.pilotaudit;

import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/** Host-only reflection/canonical-data reproduction against actual pure domain
 * classes. No Android context, ADB, file storage, native key or provider. */
public final class PilotArchiveFixtureHostTest {
    private static final String P="00000000000000000000000000000001",A="AT0010001010012345678901234567890",B="AT0010001010012345678901234567891";
    interface Action{void run()throws Exception;}
    private static Class<?> type(String name)throws Exception{return Class.forName("at.energieagent.austria."+name);}
    private static Method method(Class<?> cls,String name,Class<?>... params)throws Exception{Method method=cls.getDeclaredMethod(name,params);method.setAccessible(true);return method;}
    private static Object invoke(Method method,Object receiver,Object... values)throws Exception{try{return method.invoke(receiver,values);}catch(InvocationTargetException wrapped){Throwable cause=wrapped.getTargetException();if(cause instanceof Exception)throw(Exception)cause;throw new AssertionError("Unexpected domain error");}}
    private static Object call(Object object,String name,Class<?>[] types,Object... values)throws Exception{return invoke(method(object.getClass(),name,types),object,values);}
    private static Object make(Class<?> cls,Class<?>[] types,Object... values)throws Exception{Constructor<?> c=cls.getDeclaredConstructor(types);c.setAccessible(true);return c.newInstance(values);}
    private static Object field(Object value,String name)throws Exception{java.lang.reflect.Field field=value.getClass().getDeclaredField(name);field.setAccessible(true);return field.get(value);}
    private static Exception failure(String code)throws Exception{return(Exception)make(type("PilotHistory$Failure"),new Class<?>[]{String.class},code);}
    private static void check(boolean value){if(!value)throw new AssertionError("Host archive fixture assertion failed");}
    private static void refuses(String code,Action action)throws Exception{try{action.run();throw new AssertionError("Missing refusal");}catch(Exception error){check(code.equals(PilotFailureDiagnostics.nativeCode(error)));}}
    private static Map<String,Object> map(Object... values){Map<String,Object> out=new LinkedHashMap<>();for(int i=0;i<values.length;i+=2)out.put((String)values[i],values[i+1]);return out;}
    private static Map<String,Object> day(){LocalDate date=LocalDate.now(ZoneId.of("Europe/Vienna")).minusDays(1);long start=date.atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();List<Map<String,Object>> rows=new ArrayList<>();for(long at=start;at<end;at+=900000)rows.add(map("start",at,"end",at+900000,"kwh",0.25,"quality","measured"));int n=rows.size();return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",n,"intervals",rows,"receivedIntervals",n,"missingIntervals",0,"complete",true,"demo",false);}
    @SuppressWarnings("unchecked")public static void main(String[] args)throws Exception{
        check("reflection-method".equals(PilotFailureDiagnostics.kind(new NoSuchMethodException("PRIVATE-SECRET-SENTINEL"))));check("reflection-field".equals(PilotFailureDiagnostics.kind(new NoSuchFieldException("PRIVATE-SECRET-SENTINEL"))));check(PilotFailureDiagnostics.nativeCode(new Exception("archive-target-not-empty"))==null);check("unclassified".equals(PilotFailureDiagnostics.kind(new Exception("PRIVATE-SECRET-SENTINEL"))));System.out.println("PASS diagnostics expose only fixed categories, never exception messages");
        Exception nativeFailure=failure("archive-target-not-empty");check("native-history".equals(PilotFailureDiagnostics.kind(nativeFailure)));check("archive-target-not-empty".equals(PilotFailureDiagnostics.nativeCode(new InvocationTargetException(nativeFailure))));check(PilotFailureDiagnostics.nativeCode(failure("PRIVATE-SECRET-SENTINEL"))==null);System.out.println("PASS only allowlisted native codes survive bounded reflection unwrapping");
        Class<?> historyType=type("PilotHistory"),storeType=type("PilotHistory$Store"),sourceType=type("PilotHistory$Source"),clockType=type("PilotHistory$Clock"),cancelType=type("PilotHistory$Cancellation"),coreType=type("PilotArchiveCore"),emptyType=type("PilotArchiveCore$EmptyTarget"),archiveClock=type("PilotArchiveCore$Clock");ClassLoader loader=historyType.getClassLoader();AtomicReference<Object> state=new AtomicReference<>();
        Object store=Proxy.newProxyInstance(loader,new Class<?>[]{storeType},(p,m,a)->{if(m.getName().equals("read"))return state.get();if(m.getName().equals("write")){state.set(a[0]);return null;}if(m.getName().equals("remove")){state.set(null);return null;}return null;});Object source=Proxy.newProxyInstance(loader,new Class<?>[]{sourceType},(p,m,a)->{if(m.getName().equals("read"))throw new AssertionError("Provider forbidden");if(m.getName().equals("isRetryable"))return false;return null;});Object clock=Proxy.newProxyInstance(loader,new Class<?>[]{clockType},(p,m,a)->System.currentTimeMillis());Object history=make(historyType,new Class<?>[]{String.class,storeType,sourceType,clockType,int.class},P,store,source,clock,30);Object cancellation=Proxy.newProxyInstance(loader,new Class<?>[]{cancelType},(p,m,a)->false);call(history,"bind",new Class<?>[]{String.class,boolean.class},A,true);call(history,"acceptDay",new Class<?>[]{String.class,Map.class,cancelType},A,day(),cancellation);
        Object empty=Proxy.newProxyInstance(loader,new Class<?>[]{emptyType},(p,m,a)->{if(state.get()!=null)throw failure("archive-target-not-empty");return null;});Object time=Proxy.newProxyInstance(loader,new Class<?>[]{archiveClock},(p,m,a)->System.currentTimeMillis());Object archive=make(coreType,new Class<?>[]{String.class,storeType,emptyType,archiveClock,int.class},P,store,empty,time,30);Map<String,Object> portable=(Map<String,Object>)call(archive,"snapshot",new Class<?>[0]);Class<?> crypto=type("PilotHistoryBackup");char[] code=(char[])invoke(method(crypto,"createRecoveryCode"),null);byte[] encrypted=null;
        try{
            encrypted=(byte[])invoke(method(crypto,"encrypt",Map.class,char[].class),null,portable,code);Map<String,Object> decoded=(Map<String,Object>)invoke(method(crypto,"decrypt",byte[].class,char[].class),null,encrypted,code);refuses("archive-target-not-empty",()->call(archive,"plan",new Class<?>[]{Map.class},decoded));call(history,"clear",new Class<?>[0]);Object plan=call(archive,"plan",new Class<?>[]{Map.class},decoded);check(A.equals(field(plan,"meter"))&&Integer.valueOf(1).equals(field(plan,"dayCount")));method(coreType,"restore",plan.getClass(),String.class,boolean.class);System.out.println("PASS actual domain reflection signatures and preview fields match the native fixture");
            refuses("confirmation-required",()->call(archive,"restore",new Class<?>[]{plan.getClass(),String.class,boolean.class},plan,A,false));refuses("archive-wrong-confirmation",()->call(archive,"restore",new Class<?>[]{plan.getClass(),String.class,boolean.class},plan,B,true));Object restored=call(archive,"restore",new Class<?>[]{plan.getClass(),String.class,boolean.class},plan,A,true);Map<?,?> saved=(Map<?,?>)call(restored,"toMap",new Class<?>[0]);check(Boolean.FALSE.equals(saved.get("enabled"))&&saved.get("nextAttemptAt")==null&&portable.equals(call(archive,"snapshot",new Class<?>[0])));System.out.println("PASS canonical encrypted export/delete/confirmation/paused restore on pure memory ports");
        }finally{Arrays.fill(code,'\0');if(encrypted!=null)Arrays.fill(encrypted,(byte)0);call(archive,"close",new Class<?>[0]);call(history,"clear",new Class<?>[0]);}
        System.out.println("4 HOST FIXTURE GROUPS PASS; no native Android filesystem-alias or Keystore proof");
    }
}
