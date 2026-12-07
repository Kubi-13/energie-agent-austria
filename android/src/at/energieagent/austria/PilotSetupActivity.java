package at.energieagent.austria;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Separate private-pilot entrance. Credentials stay in native widgets; the
 * example WebView has no reference to this activity/controller or its stores. */
public final class PilotSetupActivity extends Activity {
    private LinearLayout content;
    private TextView status;
    private EditText clientId,clientSecret,apiKey;
    private CheckBox remember;
    private Button connect;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private PilotConnectionController controller;
    private volatile boolean alive;
    private boolean busy;
    private char[][] pending;
    private AlertDialog choiceDialog;
    private volatile long uiGeneration;
    private CheckBox agentToggle;
    private TextView agentHint;
    private PilotConsumptionChart chart;
    private TextView chartSelection;
    private static final String HELP="Guten Tag,\nmeine PROD-Anwendung „Energie Agent Austria Pilot“ für WN_SMART_METER_API 1.0 zeigt im Entwicklerportal LIVE. Bitte bestätigen Sie die Verknüpfung mit meinem Smart-Meter-Konto und den aktuell vorgesehenen individuellen Client-Credentials-Zugang.\nSind die Smart-Meter-Client-ID und das Smart-Meter-Client-Secret getrennt von den OAuth-Feldern des Entwicklerportals? Wo kann ich sie geschützt abrufen? Bitte bestätigen Sie auch den Token-Endpunkt, die erforderlichen Header, Leserechte, Ablauf/Widerruf und Abruflimits für einen privaten Android-Pilot mit einem eigenen Zählpunkt.\nDie Anmeldung und Speicherung erfolgen ausschließlich lokal. Ein gemeinsames Secret soll nicht verteilt werden. Eine öffentliche Nutzung durch weitere Haushalte ist ein gesonderter Schritt.\nApplication-Name und die registrierte Smart-Meter-E-Mail ergänze ich selbst in meiner Nachricht an den offiziellen Support. Bitte keine Schlüssel oder Tokens ungeschützt übermitteln.\nVielen Dank.";
    @Override public void onCreate(Bundle ignored){
        super.onCreate(null);alive=true;getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(!PilotConnectionPolicy.PACKAGE.equals(getPackageName())){finish();return;}
        controller=new PilotConnectionController(this);draw();
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,int size){TextView t=new TextView(this);t.setText(value);t.setTextColor(Color.WHITE);t.setTextSize(size);t.setPadding(0,dp(9),0,dp(9));return t;}
    private void title(String value){TextView t=text(value,26);t.setTypeface(null,Typeface.BOLD);content.addView(t);}
    private Button button(String value,Runnable run){Button b=new Button(this);b.setText(value);b.setAllCaps(false);b.setTextColor(Color.WHITE);GradientDrawable bg=new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,new int[]{Color.rgb(81,43,130),Color.rgb(15,86,70)});bg.setCornerRadius(dp(14));b.setBackground(bg);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(58));lp.setMargins(0,dp(10),0,dp(8));content.addView(b,lp);b.setOnClickListener(v->run.run());return b;}
    private EditText field(String label,boolean secret,int maximum){content.addView(text(label,18));EditText input=new EditText(this);input.setSingleLine(true);input.setTextColor(Color.WHITE);input.setTextSize(18);input.setSaveEnabled(false);input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);input.setInputType(InputType.TYPE_CLASS_TEXT|(secret?InputType.TYPE_TEXT_VARIATION_PASSWORD:InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD)|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);input.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING|EditorInfo.IME_ACTION_NEXT);input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maximum)});input.setEnabled(PilotConnectionPolicy.accountProfileConfirmed());content.addView(input,new LinearLayout.LayoutParams(-1,dp(54)));return input;}
    private void draw(){
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);content=new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);content.setPadding(dp(22),dp(32),dp(22),dp(30));content.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{Color.rgb(27,17,42),Color.rgb(12,35,30)}));scroll.addView(content);setContentView(scroll);
        content.addView(text("Energie Agent Austria · privater Pilot",18));title("Deinen Zähler verbinden");
        if(!PilotConnectionPolicy.accountProfileConfirmed()){
            content.addView(text("Eine freigegebene Entwickler-Anwendung allein reicht noch nicht. Auch dein Smart-Meter-Konto muss damit verbunden sein.",20));
            button("Anfrage zur Kontoverknüpfung kopieren",()->{ClipboardManager c=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);c.setPrimaryClip(ClipData.newPlainText("EAA · Anfrage ohne Zugangsdaten",HELP));status.setText("Anfragetext kopiert. Ergänze deine Angaben nur in deiner eigenen Nachricht an den offiziellen Support.");});
            content.addView(text("Der vorbereitete Zugang verwendet drei Angaben. Ob dieses Verfahren für dein Konto gilt, muss noch bestätigt werden. Verwende hier keine anderen OAuth-Daten aus dem Entwicklerportal.",18));
        }else content.addView(text("Trage deinen freigegebenen persönlichen Smart-Meter-Zugang ein. Deine Angaben bleiben auf diesem Gerät.",20));
        apiKey=field("API-Key aus dem Entwicklerportal",true,1024);clientId=field("Smart-Meter-Client-ID",true,1024);clientSecret=field("Smart-Meter-Client-Secret",true,4096);
        remember=new CheckBox(this);remember.setText("Zugang verschlüsselt auf diesem Gerät merken");remember.setTextColor(Color.WHITE);remember.setSaveEnabled(false);remember.setEnabled(PilotConnectionPolicy.accountProfileConfirmed());content.addView(remember);
        content.addView(text("Ohne Speichern gilt der Zugang nur bis zum Schließen. Mit Speicherung verlangt diese Pilotversion spätestens nach 30 Tagen eine neue Bestätigung. Sicherungen enthalten keine Zugangsdaten.",16));
        connect=button("Zugang prüfen",this::begin);connect.setEnabled(PilotConnectionPolicy.accountProfileConfirmed());
        status=text(PilotConnectionPolicy.accountProfileConfirmed()?"Noch keine Verbindung.":"Echter Abruf bleibt bis zur Kontoverknüpfung und technischen Abnahme gesperrt.",18);status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);content.addView(status);
        if(PilotConnectionPolicy.accountProfileConfirmed())button("Gespeicherten Zugang öffnen",()->{if(busy)return;controller.close();controller=new PilotConnectionController(this);final PilotConnectionController target=controller;final long operation=++uiGeneration;busy=true;connect.setEnabled(false);worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;if(!target.reopen())throw new Exception();runOnUiThread(()->{if(alive&&operation==uiGeneration)confirmed(target.selectedMeter());});}catch(Exception error){showFailure(operation);}});});
        button("Pilotdaten auf diesem Gerät löschen",this::deleteLocal);
        button("Gespeicherte Verbrauchswerte ansehen",()->{if(!busy){wipe();startActivity(new Intent(this,PilotHistoryActivity.class));}});
        button("Verbrauchshistorie sichern oder öffnen",()->{if(!busy){wipe();startActivity(new Intent(this,PilotBackupActivity.class));}});
        button("Mit Beispieldaten ausprobieren",()->{alive=false;uiGeneration++;controller.close();clearPending();wipe();startActivity(new Intent(this,MainActivity.class));finish();});
    }
    private char[] chars(EditText e){char[] out=new char[e.length()];e.getText().getChars(0,e.length(),out,0);return out;}
    private void wipe(){if(clientId!=null)clientId.getText().clear();if(clientSecret!=null)clientSecret.getText().clear();if(apiKey!=null)apiKey.getText().clear();}
    private void deleteLocal(){if(busy)return;new AlertDialog.Builder(this).setTitle("Lokale Pilotdaten löschen?").setMessage("Nur gespeicherter Zugang, Verbrauchshistorie und tägliche Abrufe dieser getrennten Pilot-App werden entfernt. Andere App-Installationen und dein Anbieter-Konto bleiben bestehen.").setNegativeButton("Zurück",null).setPositiveButton("Löschen",(dialog,which)->{final PilotConnectionController target=controller;final long operation=++uiGeneration;busy=true;worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;target.disconnect();runOnUiThread(()->{if(alive&&operation==uiGeneration){target.close();controller=new PilotConnectionController(this);busy=false;clearPending();wipe();draw();status.setText("Lokale Pilotdaten gelöscht. Die Freigabe beim Anbieter verwaltest du dort getrennt.");}});}catch(Exception error){runOnUiThread(()->{if(alive&&operation==uiGeneration){busy=false;status.setText("Löschung nicht vollständig bestätigt. Bitte erneut prüfen.");}});}});}).show();}
    private void clearPending(){if(choiceDialog!=null){choiceDialog.dismiss();choiceDialog=null;}if(pending!=null){clear(pending);pending=null;}}
    private void begin(){
        if(busy||!alive||!PilotConnectionPolicy.accountProfileConfirmed())return;
        controller.close();controller=new PilotConnectionController(this);final PilotConnectionController target=controller;
        final long operation=++uiGeneration;final char[] id=chars(clientId),secret=chars(clientSecret),key=chars(apiKey);pending=new char[][]{id,secret,key};final boolean save=remember.isChecked();wipe();busy=true;connect.setEnabled(false);status.setText("Zugang wird geprüft …");
        worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;List<WienerNetzePilotRuntime.MeterChoice> choices=target.begin(id,secret,key);runOnUiThread(()->{if(!alive||operation!=uiGeneration){clear(id,secret,key);return;}choose(choices,save,id,secret,key,operation,target);});}catch(Exception error){clear(id,secret,key);showFailure(operation);}});
    }
    private static void clear(char[]... values){for(char[] value:values)Arrays.fill(value,'\0');}
    private void choose(List<WienerNetzePilotRuntime.MeterChoice> choices,boolean save,char[] id,char[] secret,char[] key,long operation,PilotConnectionController target){
        if(choices.isEmpty()){clear(id,secret,key);showFailure(operation);return;}
        CharSequence[] labels=new CharSequence[choices.size()];for(int i=0;i<choices.size();i++)labels[i]=choices.get(i).confirmationLabel();
        final int[] selected={0};choiceDialog=new AlertDialog.Builder(this).setTitle("Deinen Zählpunkt bestätigen").setSingleChoiceItems(labels,0,(d,which)->selected[0]=which)
            .setPositiveButton("Diesen Zählpunkt verwenden",(d,w)->{if(!alive||operation!=uiGeneration){clear(id,secret,key);return;}worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;String meter=target.confirm(choices.get(selected[0]),true,save,id,secret,key);clear(id,secret,key);runOnUiThread(()->{if(alive&&operation==uiGeneration)confirmed(meter);});}catch(Exception error){clear(id,secret,key);showFailure(operation);}});})
            .setNegativeButton("Abbrechen",(d,w)->{clear(id,secret,key);controller.cancel();finishBusy("Verbindung abgebrochen. Keine Werte übernommen.");})
            .setOnCancelListener(d->{clear(id,secret,key);controller.cancel();finishBusy("Verbindung abgebrochen. Keine Werte übernommen.");}).create();choiceDialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);choiceDialog.show();
    }
    private void finishBusy(String message){if(!alive)return;clearPending();busy=false;connect.setEnabled(PilotConnectionPolicy.accountProfileConfirmed());status.setText(message);}
    private void showFailure(long operation){runOnUiThread(()->{if(operation==uiGeneration)finishBusy("Der Zugang konnte nicht bestätigt werden. Prüfe deinen persönlichen Smart-Meter-Zugang. Es wurden keine unklaren Werte übernommen.");});}
    private void confirmed(String meter){
        clearPending();content.removeAllViews();agentToggle=null;agentHint=null;chart=null;chartSelection=null;title("Zählpunkt bestätigt");content.addView(text("Dein Zählpunkt endet mit …"+meter.substring(meter.length()-6),20));
        status=text("Lies jetzt einen abgeschlossenen Tag und vergleiche ihn mit deinem offiziellen Portal.",18);content.addView(status);
        connect=button("Verbrauch für gestern lesen",()->{if(busy)return;final PilotConnectionController target=controller;final long operation=++uiGeneration;busy=true;connect.setEnabled(false);status.setText("Werte werden abgerufen …");worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;Map<String,Object> day=target.readYesterday();runOnUiThread(()->{if(alive&&operation==uiGeneration)showDay(day);});}catch(Exception error){showFailure(operation);}});});
        busy=false;button("Zugang und Pilotdaten löschen",()->{if(busy)return;new AlertDialog.Builder(this).setTitle("Pilotdaten löschen?").setMessage("Der gespeicherte Zugang und die lokalen Verbrauchswerte dieser Pilot-App werden gelöscht. Deinen Anbieterzugang widerrufst du zusätzlich beim Anbieter.").setNegativeButton("Zurück",null).setPositiveButton("Löschen",(d,w)->{final PilotConnectionController target=controller;final long operation=++uiGeneration;busy=true;worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;target.disconnect();runOnUiThread(()->{if(alive&&operation==uiGeneration){target.close();controller=new PilotConnectionController(this);busy=false;draw();}});}catch(Exception error){runOnUiThread(()->{if(alive&&operation==uiGeneration){busy=false;status.setText("Löschung nicht vollständig bestätigt. Bitte erneut prüfen.");}});}});}).show();});
    }
    @SuppressWarnings("unchecked")private void showDay(Map<String,Object> day){
        try{PilotLocalAnalysis.Result result=PilotLocalAnalysis.analyze(day);String amount=result.kwh==null?"":": "+PilotChartModel.number(result.kwh)+" kWh";
            finishBusy("Eigene API-Werte vom "+day.get("date")+"\n"+result.amountLabel+amount+"\nVorhandene Viertelstunden: "+result.present+" / "+result.expected+"\nBitte mit dem offiziellen Portal vergleichen. Fehlende Werte werden nicht als Null ergänzt.");
            if(chart==null){content.addView(text("Vortag · kWh je Viertelstunde",20));chart=new PilotConsumptionChart(this);content.addView(chart,new LinearLayout.LayoutParams(-1,dp(240)));chartSelection=text("",18);content.addView(chartSelection);chart.setSelectionConsumer(value->chartSelection.setText(value));}chart.setDay(day);chartSelection.setText(chart.selectedText());
            if(agentToggle==null){agentToggle=new CheckBox(this);agentToggle.setText("Lokalen Energie-Agenten einschalten");agentToggle.setTextColor(Color.WHITE);agentHint=text(result.hint,18);agentHint.setVisibility(View.GONE);agentToggle.setOnCheckedChangeListener((b,on)->agentHint.setVisibility(on?View.VISIBLE:View.GONE));content.addView(agentToggle);content.addView(agentHint);
                CheckBox compared=new CheckBox(this);compared.setText("Ersten Tag mit dem offiziellen Portal verglichen");compared.setTextColor(Color.WHITE);content.addView(compared);Button daily=button("Täglich automatisch aktualisieren",()->{if(busy||!compared.isChecked())return;final PilotConnectionController target=controller;final long operation=++uiGeneration;busy=true;worker.execute(()->{try{if(!alive||operation!=uiGeneration)return;target.enableDaily(true);runOnUiThread(()->{if(alive&&operation==uiGeneration)finishBusy("Tägliche Aktualisierung eingeschaltet. Android kann den Zeitpunkt verschieben.");});}catch(Exception error){runOnUiThread(()->{if(alive&&operation==uiGeneration)finishBusy("Täglicher Abruf nicht bestätigt. Dafür muss der Zugang verschlüsselt gespeichert und noch gültig sein.");});}});});daily.setEnabled(false);compared.setOnCheckedChangeListener((b,on)->daily.setEnabled(on));
            }else agentHint.setText(result.hint);
        }catch(Exception error){finishBusy("Die erhaltenen Werte konnten nicht sicher angezeigt werden.");}
    }
    @Override public void onSaveInstanceState(Bundle out){/* No credential/view state is serialized. */}
    @Override protected void onStop(){if(busy&&alive){uiGeneration++;controller.close();clearPending();wipe();controller=new PilotConnectionController(this);busy=false;draw();status.setText("Einrichtung unterbrochen. Bitte starte die Verbindungsprüfung erneut.");}else wipe();super.onStop();}
    @Override protected void onDestroy(){alive=false;uiGeneration++;if(controller!=null)controller.close();clearPending();wipe();worker.shutdownNow();super.onDestroy();}
}
