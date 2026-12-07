package at.energieagent.austria;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.text.InputFilter;
import android.text.InputType;
import android.text.method.PasswordTransformationMethod;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.Closeable;
import java.io.FilterInputStream;
import java.io.FilterOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Native offline API-history backup. No login/store/provider-policy access,
 * WebView, analytics, plaintext file or saved credential/recovery-code state. */
public final class PilotBackupActivity extends Activity {
    private static final int OPEN=8451,SAVE=8452;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ThreadPoolExecutor worker=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(1));
    // A late descriptor can be closed while an earlier provider-cancel IPC is
    // still returning. Neither path blocks the Android callback thread.
    private final ThreadPoolExecutor closer=new ThreadPoolExecutor(2,2,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(2));
    private final AtomicReference<PilotArchiveLease> openLease=new AtomicReference<>();
    private PilotArchiveTask ownedTask;
    private volatile long generation;private volatile boolean alive;private boolean busy,awaitingPicker,saving;
    private PilotLocalArchive archive;private byte[] pendingCipher;private long validUntil;private Future<?> task;private Runnable deadline;
    private TextView status;private Button saveButton,openButton;private AlertDialog dialog;private EditText codeInput;private TextView codeDisplay;private char[] displayedCode;
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,int size){TextView view=new TextView(this);view.setText(value);view.setTextSize(size);view.setTextColor(Color.WHITE);view.setPadding(0,dp(8),0,dp(8));view.setSaveEnabled(false);return view;}
    private LinearLayout column(){LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(20),dp(16),dp(20),dp(16));box.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);box.setSaveEnabled(false);return box;}
    private ScrollView dialogBody(LinearLayout box){ScrollView scroll=new ScrollView(this);scroll.setSaveEnabled(false);scroll.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);scroll.addView(box);return scroll;}
    private Button button(LinearLayout box,String label,Runnable action){Button b=new Button(this);b.setText(label);b.setTextColor(Color.WHITE);b.setTextSize(18);GradientDrawable background=new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,new int[]{0xff59268b,0xff08654e});background.setCornerRadius(dp(14));b.setBackground(background);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,dp(8),0,dp(8));b.setPadding(dp(14),dp(14),dp(14),dp(14));box.addView(b,lp);b.setOnClickListener(v->action.run());return b;}
    @Override public void onCreate(Bundle state){super.onCreate(null);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);alive=true;
        try{archive=new PilotLocalArchive(this);}catch(Exception error){finish();return;}
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);LinearLayout box=column();box.setBackgroundColor(0xff171021);scroll.addView(box);box.addView(text("Verbrauchswerte sichern",28));box.addView(text("Deine API-Verbrauchshistorie bleibt verschlüsselt in einer lokalen Datei. Für Verträge und Zählerfotos verwende die bisherige App-Sicherung.",18));
        saveButton=button(box,"Sicherung erstellen",this::create);openButton=button(box,"Sicherung öffnen",this::pickOpen);status=text("Wähle einen Schritt.",18);status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);box.addView(status);button(box,"Zurück",()->{if(!busy&&!awaitingPicker)finish();});setContentView(scroll);
    }
    private void secure(AlertDialog value){if(value.getWindow()!=null){value.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);value.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);}}
    private void show(AlertDialog value){dialog=value;secure(value);value.show();secure(value);}
    private boolean current(long ticket){return alive&&generation==ticket&&!Thread.currentThread().isInterrupted();}
    private void check(long ticket)throws Exception{if(!current(ticket))throw new Exception("archive-cancelled");}
    private void busy(boolean value,String message){busy=value;if(saveButton!=null){saveButton.setEnabled(!value&&!awaitingPicker);openButton.setEnabled(!value&&!awaitingPicker);}if(status!=null)status.setText(message);}
    private void clearCode(){if(displayedCode!=null)Arrays.fill(displayedCode,'\0');displayedCode=null;if(codeDisplay!=null)codeDisplay.setText("");codeDisplay=null;if(codeInput!=null)codeInput.getText().clear();codeInput=null;}
    private void dismiss(){AlertDialog previous=dialog;dialog=null;if(previous!=null)previous.dismiss();clearCode();}
    private void clearCipher(){if(pendingCipher!=null)Arrays.fill(pendingCipher,(byte)0);pendingCipher=null;validUntil=0;}
    private void done(long ticket,String message){main.post(()->{if(!current(ticket))return;stopDeadline();busy(false,message);});}
    private void error(long ticket,Throwable error){done(ticket,message(error));}
    private String message(Throwable error){String code=error instanceof PilotHistory.Failure?((PilotHistory.Failure)error).code():error instanceof PilotHistoryBackup.Failure?((PilotHistoryBackup.Failure)error).code():error.getMessage();
        if("archive-no-values".equals(code))return "Hier sind keine Verbrauchswerte innerhalb der Speicherfrist gespeichert.";
        if("archive-target-not-empty".equals(code))return "Auf diesem Gerät liegen bereits Pilotdaten oder ein Zugang. Die Datei wird nicht darübergeschrieben. Verwende für den Gerätewechsel eine neue, leere Pilotinstallation.";
        if("archive-expired-values".equals(code))return "Die Sicherung enthält Werte außerhalb der Speicherfrist. Es wurde nichts übernommen. Erstelle auf dem bisherigen Gerät eine aktuelle Sicherung.";
        if("archive-future-values".equals(code)||"clock-error".equals(code))return "Bitte prüfe Datum und Uhrzeit des Geräts. Die Daten konnten nicht sicher eingeordnet werden.";
        if("backup-invalid-code".equals(code))return "Bitte prüfe den vollständigen Rettungscode auf deinem Papier.";
        if("backup-invalid-file".equals(code)||"backup-invalid-data".equals(code))return "Diese Datei ist keine unterstützte API-Verlaufssicherung. Wähle deine Datei mit der Endung .eaa-api-history.";
        if("backup-open-failed".equals(code))return "Datei oder Rettungscode passen nicht. Es wurde nichts übernommen. Du kannst dieselbe Datei erneut öffnen.";
        if("backup-resource-limit".equals(code)||error instanceof OutOfMemoryError)return "Für diese Datei ist gerade zu wenig Speicher frei oder sie ist zu groß. Schließe andere Apps und versuche es erneut.";
        if("archive-restore-unconfirmed".equals(code))return "Die Übernahme konnte nicht vollständig bestätigt werden. Öffne die Übersicht und prüfe den gespeicherten Stand.";
        if("archive-target-busy".equals(code))return "Ein Vorgang wird noch beendet. Warte kurz und öffne die Sicherung danach erneut.";
        if("archive-existing-document".equals(code))return "Diese Datei ist bereits befüllt. Bitte wähle einen neuen Dateinamen.";
        return "Der Schritt konnte nicht bestätigt werden. Bitte versuche es erneut. Bestehende Dateien werden nicht automatisch entfernt.";
    }
    private void create(){if(busy||awaitingPicker||!alive)return;dismiss();clearCipher();final long ticket=++generation;busy(true,"Sicherung wird vorbereitet …");
        submit(()->{char[] code=null;try{Map<String,Object> portable=archive.snapshot();long until=archive.validUntil(portable);check(ticket);code=PilotHistoryBackup.createRecoveryCode();char[] ready=code;code=null;main.post(()->{if(!current(ticket)){Arrays.fill(ready,'\0');return;}busy(false,"Rettungscode auf Papier aufschreiben.");showCode(ready,until);});}catch(Exception|OutOfMemoryError failure){error(ticket,failure);}finally{if(code!=null)Arrays.fill(code,'\0');}},ticket);
    }
    private void showCode(char[] code,long until){displayedCode=code;LinearLayout box=column();box.addView(text("Schreibe diesen Rettungscode vollständig auf Papier. Bewahre ihn getrennt von der Datei auf.",18));codeDisplay=text("",20);codeDisplay.setTypeface(Typeface.MONOSPACE);codeDisplay.setText(code,0,code.length);box.addView(codeDisplay);CheckBox paper=new CheckBox(this);paper.setText("Ich habe den Code vollständig aufgeschrieben");paper.setTextColor(Color.WHITE);box.addView(paper);
        AlertDialog value=new AlertDialog.Builder(this).setTitle("Dein Rettungscode").setView(dialogBody(box)).setNegativeButton("Abbrechen",(d,w)->{clearCode();busy(false,"Sicherung abgebrochen.");}).setPositiveButton("Datei speichern",null).create();value.setOnDismissListener(d->clearCode());show(value);value.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);paper.setOnCheckedChangeListener((b,on)->value.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(on));
        value.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{if(!paper.isChecked()||displayedCode==null||busy)return;char[] owned=displayedCode.clone();dismiss();final long ticket=++generation;busy(true,"Datei wird verschlüsselt …");submit(()->{byte[] cipher=null;try{Map<String,Object> portable=archive.snapshot();long expires=Math.min(until,archive.validUntil(portable));BackupTransferBudget.requireLength(PilotArchiveIO.estimatedFrameBytes(portable));check(ticket);cipher=PilotHistoryBackup.encrypt(portable,owned);BackupTransferBudget.requireLength(cipher.length);check(ticket);byte[] ready=cipher;cipher=null;main.post(()->{if(!current(ticket)){Arrays.fill(ready,(byte)0);return;}pendingCipher=ready;validUntil=expires;openPicker(true,ticket);});}catch(Exception|OutOfMemoryError failure){error(ticket,failure);}finally{Arrays.fill(owned,'\0');if(cipher!=null)Arrays.fill(cipher,(byte)0);}},()->Arrays.fill(owned,'\0'),ticket);});
    }
    private void pickOpen(){if(busy||awaitingPicker||!alive)return;dismiss();clearCipher();openPicker(false,++generation);}
    private void openPicker(boolean save,long ticket){if(!current(ticket))return;try{saving=save;Intent intent=new Intent(save?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).setType(save?"application/octet-stream":"*/*").addCategory(Intent.CATEGORY_OPENABLE);intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,false);intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|(save?Intent.FLAG_GRANT_WRITE_URI_PERMISSION:0));if(save)intent.putExtra(Intent.EXTRA_TITLE,"EAA-Verbrauchshistorie"+PilotHistoryBackup.FILE_EXTENSION);awaitingPicker=true;busy(false,save?"Wähle einen lokalen Ordner und speichere die Datei.":"Wähle deine lokale Verlaufssicherung.");startActivityForResult(intent,save?SAVE:OPEN);}catch(Exception failure){awaitingPicker=false;clearCipher();error(ticket,failure);}}
    private Uri selected(Intent data,boolean writing)throws Exception {
        Uri uri=data==null?null:data.getData();if(uri==null||!"content".equals(uri.getScheme())||!InvoicePolicy.localAuthority(uri.getAuthority())||uri.getQuery()!=null||uri.getFragment()!=null||!DocumentsContract.isDocumentUri(this,uri)||DocumentsContract.isTreeUri(uri))throw new Exception("archive-local-document-required");
        if(data.getClipData()!=null&&(data.getClipData().getItemCount()!=1||!uri.equals(data.getClipData().getItemAt(0).getUri())))throw new Exception("archive-one-document-required");ProviderInfo provider=getPackageManager().resolveContentProvider(uri.getAuthority(),0);if(provider==null||provider.applicationInfo==null||provider.applicationInfo.uid==Process.myUid()||(provider.applicationInfo.flags&(ApplicationInfo.FLAG_SYSTEM|ApplicationInfo.FLAG_UPDATED_SYSTEM_APP))==0)throw new Exception("archive-local-document-required");int required=Intent.FLAG_GRANT_READ_URI_PERMISSION|(writing?Intent.FLAG_GRANT_WRITE_URI_PERMISSION:0);if((data.getFlags()&required)!=required||checkUriPermission(uri,Process.myPid(),Process.myUid(),required)!=PackageManager.PERMISSION_GRANTED)throw new Exception("archive-uri-grant-required");return uri;
    }
    private void deferredClose(Closeable stream,Runnable cancelOpening){
        Runnable action=()->{try{if(stream!=null)stream.close();}catch(Exception ignored){}finally{if(cancelOpening!=null)try{cancelOpening.run();}catch(Exception ignored){}}};
        try{closer.execute(action);}catch(Exception ignored){if(Looper.myLooper()!=Looper.getMainLooper())action.run();}
    }
    private PilotArchiveLease lease(long ticket)throws Exception{
        check(ticket);PilotArchiveLease value=new PilotArchiveLease(()->current(ticket),this::deferredClose);
        if(!openLease.compareAndSet(null,value))throw new Exception("archive-target-busy");return value;
    }
    private InputStream input(Uri uri,long ticket)throws Exception{
        PilotArchiveLease lease=lease(ticket);CancellationSignal cancel=new CancellationSignal();ParcelFileDescriptor descriptor=null;boolean handedOff=false;
        try{lease.opening(cancel::cancel);check(ticket);descriptor=getContentResolver().openFileDescriptor(uri,"r",cancel);if(descriptor==null)throw new Exception("archive-file-unavailable");
            FilterInputStream wrapped=new FilterInputStream(new ParcelFileDescriptor.AutoCloseInputStream(descriptor)){@Override public void close()throws java.io.IOException{try{super.close();}finally{lease.finished(this);openLease.compareAndSet(lease,null);}}};
            handedOff=true;lease.acquired(wrapped);return wrapped;
        }catch(Exception|OutOfMemoryError error){lease.cancel();openLease.compareAndSet(lease,null);if(!handedOff&&descriptor!=null)deferredClose(descriptor,null);throw error;}
    }
    private OutputStream output(Uri uri,long ticket)throws Exception{
        PilotArchiveLease lease=lease(ticket);CancellationSignal cancel=new CancellationSignal();ParcelFileDescriptor descriptor=null;boolean handedOff=false;
        try{lease.opening(cancel::cancel);check(ticket);descriptor=getContentResolver().openFileDescriptor(uri,"w",cancel);if(descriptor==null)throw new Exception("archive-file-unavailable");
            FilterOutputStream wrapped=new FilterOutputStream(new ParcelFileDescriptor.AutoCloseOutputStream(descriptor)){@Override public void write(byte[] b,int offset,int length)throws java.io.IOException{out.write(b,offset,length);}@Override public void close()throws java.io.IOException{try{super.close();}finally{lease.finished(this);openLease.compareAndSet(lease,null);}}};
            handedOff=true;lease.acquired(wrapped);return wrapped;
        }catch(Exception|OutOfMemoryError error){lease.cancel();openLease.compareAndSet(lease,null);if(!handedOff&&descriptor!=null)deferredClose(descriptor,null);throw error;}
    }
    @Override public void onActivityResult(int requestCode,int resultCode,Intent data){super.onActivityResult(requestCode,resultCode,data);if(requestCode!=OPEN&&requestCode!=SAVE)return;if(!awaitingPicker||!alive)return;awaitingPicker=false;final long ticket=generation;final boolean save=saving;if((requestCode==SAVE)!=save||resultCode!=RESULT_OK){clearCipher();busy(false,"Dateiauswahl abgebrochen.");return;}
        final Uri uri;try{uri=selected(data,save);}catch(Exception failure){clearCipher();error(ticket,failure);return;}busy(true,save?"Datei wird gespeichert und geprüft …":"Datei wird gelesen …");startDeadline(ticket);
        if(save){final byte[] cipher=pendingCipher;pendingCipher=null;final long expires=validUntil;validUntil=0;submit(()->{try{check(ticket);if(cipher==null||System.currentTimeMillis()>=expires)throw new Exception("archive-expired-values");int limit=BackupTransferBudget.currentLimit();PilotArchiveIO.writeAndVerify(new PilotArchiveIO.Document(){public InputStream read()throws Exception{return input(uri,ticket);}public OutputStream write()throws Exception{return output(uri,ticket);}},cipher,limit,()->!current(ticket));check(ticket);done(ticket,"Sicherung gespeichert und durch erneutes Lesen geprüft. Bewahre Datei und Papiercode getrennt auf.");}catch(Exception|OutOfMemoryError failure){error(ticket,failure);}finally{if(cipher!=null)Arrays.fill(cipher,(byte)0);}},()->{if(cipher!=null)Arrays.fill(cipher,(byte)0);},ticket);}
        else submit(()->{byte[] cipher=null;try{check(ticket);int limit=BackupTransferBudget.currentLimit();try(InputStream input=input(uri,ticket)){cipher=PilotArchiveIO.read(input,limit,()->!current(ticket));}check(ticket);byte[] ready=cipher;cipher=null;main.post(()->{if(!current(ticket)){Arrays.fill(ready,(byte)0);return;}stopDeadline();pendingCipher=ready;busy(false,"Gib den Rettungscode von deinem Papier ein.");showOpenCode();});}catch(Exception|OutOfMemoryError failure){error(ticket,failure);}finally{if(cipher!=null)Arrays.fill(cipher,(byte)0);}},ticket);
    }
    private void showOpenCode(){LinearLayout box=column();box.addView(text("Rettungscode von deinem Papier",18));codeInput=new EditText(this);codeInput.setTextSize(19);codeInput.setTextColor(Color.WHITE);codeInput.setSingleLine(false);codeInput.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);codeInput.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);codeInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(200)});codeInput.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);codeInput.setSaveEnabled(false);box.addView(codeInput);CheckBox visible=new CheckBox(this);visible.setText("Code anzeigen");visible.setTextColor(Color.WHITE);box.addView(visible);visible.setOnCheckedChangeListener((b,on)->{if(codeInput!=null)codeInput.setTransformationMethod(on?null:PasswordTransformationMethod.getInstance());});
        AlertDialog value=new AlertDialog.Builder(this).setTitle("Sicherung öffnen").setView(dialogBody(box)).setNegativeButton("Abbrechen",(d,w)->{clearCode();clearCipher();busy(false,"Öffnen abgebrochen.");}).setPositiveButton("Prüfen",null).create();value.setOnCancelListener(d->{clearCode();clearCipher();busy(false,"Öffnen abgebrochen.");});show(value);
        value.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{if(busy||codeInput==null||pendingCipher==null)return;char[] code=new char[codeInput.length()];codeInput.getText().getChars(0,code.length,code,0);byte[] cipher=pendingCipher;pendingCipher=null;dismiss();long ticket=++generation;busy(true,"Sicherung wird entschlüsselt und geprüft …");submit(()->{try{check(ticket);Map<String,Object> portable=PilotHistoryBackup.decrypt(cipher,code);check(ticket);PilotArchiveCore.Plan plan=archive.plan(portable);check(ticket);main.post(()->{if(current(ticket)){busy(false,"Prüfe deinen Zählpunkt vor der Übernahme.");confirm(plan);}});}catch(Exception|OutOfMemoryError failure){error(ticket,failure);}finally{Arrays.fill(code,'\0');Arrays.fill(cipher,(byte)0);}},()->{Arrays.fill(code,'\0');Arrays.fill(cipher,(byte)0);},ticket);});
    }
    private void confirm(PilotArchiveCore.Plan plan){LinearLayout box=column();box.addView(text("Zählpunkt:\n"+plan.meter,19));box.addView(text(plan.dayCount+" Messtage\n"+plan.fromDate+" bis "+plan.toDate+"\nDie Werte werden auf diesem leeren Gerät übernommen. Für neue API-Werte ist später eine eigene Anmeldung nötig.",18));CheckBox own=new CheckBox(this);own.setText("Ich bestätige diesen vollständigen Zählpunkt");own.setTextColor(Color.WHITE);box.addView(own);
        AlertDialog value=new AlertDialog.Builder(this).setTitle("Deine Daten übernehmen?").setView(dialogBody(box)).setNegativeButton("Zurück",(d,w)->busy(false,"Keine Daten übernommen.")).setPositiveButton("Übernehmen",null).create();value.setOnCancelListener(d->busy(false,"Keine Daten übernommen."));show(value);value.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);own.setOnCheckedChangeListener((b,on)->value.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(on));value.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{if(!own.isChecked()||busy)return;dismiss();long ticket=++generation;busy(true,"Verbrauchshistorie wird übernommen …");submit(()->{try{check(ticket);archive.restore(plan,plan.meter,true);check(ticket);done(ticket,"Verbrauchshistorie vollständig übernommen. Täglicher Abruf bleibt ausgeschaltet. Du kannst die Werte offline ansehen.");}catch(Exception|OutOfMemoryError failure){error(ticket,failure);}},ticket);});
    }
    private void submit(Runnable work,long ticket){submit(work,()->{},ticket);}
    private void submit(Runnable work,Runnable cleanup,long ticket){
        PilotArchiveTask next=new PilotArchiveTask(work,cleanup);PilotArchiveTask previous=ownedTask;
        if(previous!=null&&previous.cancelledRunning()){next.cancel();error(ticket,new Exception("archive-target-busy"));return;}
        ownedTask=next;try{task=worker.submit(next);}catch(Exception failure){next.cancel();clearCipher();error(ticket,failure);}
    }
    private void cancelTask(){if(ownedTask!=null)ownedTask.cancel();if(task!=null)task.cancel(true);}
    private void startDeadline(long ticket){stopDeadline();deadline=()->{if(current(ticket)){generation++;cancelTask();closeStream();clearCipher();busy(false,"Die Datei antwortet nicht rechtzeitig. Der Vorgang wurde nicht bestätigt. Bitte erneut prüfen.");}};main.postDelayed(deadline,45000);}
    private void stopDeadline(){if(deadline!=null){main.removeCallbacks(deadline);deadline=null;}}
    private void closeStream(){PilotArchiveLease lease=openLease.getAndSet(null);if(lease!=null)lease.cancel();}
    @Override public void onSaveInstanceState(Bundle state){/* Recovery codes, plaintext plans and picker state are never serialized. */}
    @Override protected void onStop(){if(!awaitingPicker){generation++;dismiss();clearCipher();stopDeadline();cancelTask();closeStream();if(archive!=null)archive.close();try{archive=new PilotLocalArchive(this);}catch(Exception ignored){}busy(false,"Bei einer Unterbrechung kann ein bestätigter Schreibvorgang bereits begonnen haben. Prüfe den Stand oder starte den Schritt erneut.");}super.onStop();}
    @Override protected void onDestroy(){alive=false;generation++;dismiss();clearCipher();stopDeadline();cancelTask();closeStream();if(archive!=null)archive.close();worker.shutdownNow();closer.shutdown();super.onDestroy();}
}
