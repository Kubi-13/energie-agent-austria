package at.energieagent.austria;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Local cached history is independent of a valid network login. This activity
 * has no controller/runtime/token reference and never starts a provider request. */
public final class PilotHistoryActivity extends Activity {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler main=new Handler(Looper.getMainLooper());
    private PilotLocalArchive archive;
    private LinearLayout content;
    private volatile boolean active;
    private volatile long generation;
    private boolean reading;
    private Map<String,Object> displayed;
    private String selectedDate,previousLatest;
    private boolean agentOn;
    private final Runnable refresh=new Runnable(){public void run(){if(active){load();main.postDelayed(this,60000);}}};
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,int sp){TextView t=new TextView(this);t.setText(value);t.setTextColor(Color.WHITE);t.setTextSize(sp);t.setPadding(0,dp(9),0,dp(9));return t;}
    @Override public void onCreate(Bundle ignored){super.onCreate(null);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);if(!PilotConnectionPolicy.PACKAGE.equals(getPackageName())){finish();return;}try{archive=new PilotLocalArchive(this);}catch(Exception error){finish();return;}ScrollView scroll=new ScrollView(this);content=new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);content.setPadding(dp(20),dp(26),dp(20),dp(30));content.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{Color.rgb(27,17,42),Color.rgb(12,35,30)}));scroll.addView(content);setContentView(scroll);}
    @Override protected void onResume(){super.onResume();if(archive==null)return;active=true;generation++;load();main.postDelayed(refresh,60000);}
    private void load(){
        if(!active||reading)return;
        reading=true;final long request=generation;
        worker.execute(()->{
            try{
                Map<String,Object> value=archive.snapshot();
                runOnUiThread(()->{
                    reading=false;if(!active)return;if(request!=generation){load();return;}
                    if(displayed==null||!displayed.equals(value)){displayed=value;render(value);}
                });
            }catch(Exception error){
                runOnUiThread(()->{
                    reading=false;if(!active)return;if(request!=generation){load();return;}
                    displayed=null;
                    if(error instanceof PilotHistory.Failure&&"archive-no-values".equals(((PilotHistory.Failure)error).code())){render(null);return;}
                    content.removeAllViews();content.addView(text("Die gespeicherten Werte konnten nicht sicher geöffnet werden. Prüfe deine Sicherung oder lösche die Pilotdaten bewusst in der Einrichtung.",20));
                });
            }
        });
    }
    @SuppressWarnings("unchecked")private void render(Map<String,Object> snapshot){
        content.removeAllViews();TextView title=text("Dein gespeicherter Verbrauch",26);title.setTypeface(null,Typeface.BOLD);content.addView(title);content.addView(text("Auf diesem Gerät · auch ohne Internet",17));
        if(snapshot==null||!(snapshot.get("days") instanceof List)||((List<?>)snapshot.get("days")).isEmpty()){content.addView(text("Noch keine gespeicherten Verbrauchswerte.",22));return;}
        List<Map<String,Object>> days=new ArrayList<>((List<Map<String,Object>>)snapshot.get("days"));days.sort(Comparator.comparing(value->(String)value.get("date"),Comparator.reverseOrder()));
        String latest=(String)days.get(0).get("date");String desired=selectedDate==null||selectedDate.equals(previousLatest)?latest:selectedDate;previousLatest=latest;
        List<String> labels=new ArrayList<>();int chosen=0;for(int i=0;i<days.size();i++){String date=(String)days.get(i).get("date");labels.add(LocalDate.parse(date).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(Locale.forLanguageTag("de-AT"))));if(date.equals(desired))chosen=i;}
        Spinner dates=new Spinner(this);ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,labels);adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);dates.setAdapter(adapter);content.addView(dates);LinearLayout details=new LinearLayout(this);details.setOrientation(LinearLayout.VERTICAL);content.addView(details);
        final int initial=chosen;dates.setSelection(initial);dates.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){public void onNothingSelected(AdapterView<?> p){}public void onItemSelected(AdapterView<?> p,View v,int position,long id){if(v instanceof TextView)((TextView)v).setTextColor(Color.WHITE);Map<String,Object> day=days.get(position);selectedDate=(String)day.get("date");showDay(details,day,snapshot);}});showDay(details,days.get(initial),snapshot);
    }
    private void showDay(LinearLayout details,Map<String,Object> day,Map<String,Object> snapshot){
        details.removeAllViews();try{PilotLocalAnalysis.Result result=PilotLocalAnalysis.analyze(day);details.addView(text(result.amountLabel,20));TextView amount=text(result.kwh==null?"Noch keine Werte":PilotChartModel.number(result.kwh)+" kWh",34);amount.setTypeface(null,Typeface.BOLD);details.addView(amount);
            details.addView(text("Verbrauchskurve · kWh je Viertelstunde",18));PilotConsumptionChart chart=new PilotConsumptionChart(this);TextView selection=text("",18);chart.setSelectionConsumer(selection::setText);chart.setDay(day);details.addView(chart,new LinearLayout.LayoutParams(-1,dp(240)));selection.setText(chart.selectedText());details.addView(selection);
            details.addView(text("Datenstand: "+day.get("date")+"\nVorhandene Viertelstunden: "+result.present+" / "+result.expected+". Fehlende Werte bleiben Datenlücken.\nZählpunkt: …"+((String)snapshot.get("meterId")).substring(27)+"\nGespeicherte Werte sind keine Live-Messung.",18));
            CheckBox agent=new CheckBox(this);agent.setText("Lokalen Energie-Agenten einschalten");agent.setTextColor(Color.WHITE);agent.setChecked(agentOn);TextView hint=text(result.hint,18);hint.setVisibility(agentOn?View.VISIBLE:View.GONE);agent.setOnCheckedChangeListener((v,on)->{agentOn=on;hint.setVisibility(on?View.VISIBLE:View.GONE);});details.addView(agent);details.addView(hint);
        }catch(Exception error){details.addView(text("Diese Tageswerte konnten nicht sicher angezeigt werden.",20));}
    }
    @Override public void onSaveInstanceState(Bundle out){/* No personal view content is serialized. */}
    @Override protected void onStop(){active=false;generation++;main.removeCallbacksAndMessages(null);displayed=null;if(content!=null)content.removeAllViews();super.onStop();}
    @Override protected void onDestroy(){active=false;generation++;main.removeCallbacksAndMessages(null);if(archive!=null)archive.close();worker.shutdownNow();super.onDestroy();}
}
