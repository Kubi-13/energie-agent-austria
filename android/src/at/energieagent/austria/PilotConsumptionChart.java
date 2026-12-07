package at.energieagent.austria;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.accessibility.AccessibilityEvent;
import java.util.Map;
import java.util.function.Consumer;

/** Private native REAL-day chart. No WebView, external assets, network or live
 * power/PV simulation. Green is the existing application's historical-use color;
 * labels, zero points and missing-value dashes carry meaning as well. */
final class PilotConsumptionChart extends View {
    private final Paint bars=new Paint(Paint.ANTI_ALIAS_FLAG),labels=new Paint(Paint.ANTI_ALIAS_FLAG),grid=new Paint(Paint.ANTI_ALIAS_FLAG),cursor=new Paint(Paint.ANTI_ALIAS_FLAG),gaps=new Paint(Paint.ANTI_ALIAS_FLAG);
    private PilotChartModel model;
    private Consumer<String> selectionConsumer;
    private int selected=-1;
    private float left,top,right,bottom;
    PilotConsumptionChart(Context context){
        super(context);bars.setColor(Color.rgb(131,237,170));labels.setColor(Color.WHITE);labels.setTextSize(sp(12));
        grid.setColor(Color.argb(45,255,255,255));grid.setStrokeWidth(dp(1));cursor.setColor(Color.WHITE);cursor.setStrokeWidth(dp(1.5f));
        gaps.setColor(Color.argb(180,230,230,236));gaps.setStrokeWidth(dp(1.2f));
        setMinimumHeight((int)dp(240));setFocusable(true);setClickable(true);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        setContentDescription("Viertelstundenverlauf. Noch keine Messwerte ausgewählt.");
    }
    void setDay(Map<String,Object> day)throws PilotHistory.Failure {
        PilotChartModel next=PilotChartModel.from(day);model=next;selected=-1;setContentDescription(next.description()+" Zeitpunkt durch Antippen wählen.");invalidate();
    }
    void setSelectionConsumer(Consumer<String> consumer){selectionConsumer=consumer;}
    String selectedText(){return model==null?"Noch keine Messwerte ausgewählt.":selected<0?"Tippe auf den Verlauf, um eine Viertelstunde anzusehen.":model.selectionText(selected);}
    private float dp(float value){return value*getResources().getDisplayMetrics().density;}
    private float sp(float value){return value*getResources().getDisplayMetrics().scaledDensity;}
    private void select(int index){
        if(model==null)return;selected=Math.max(0,Math.min(model.count-1,index));String text=selectedText();
        setContentDescription(model.description()+" "+text);invalidate();
        if(selectionConsumer!=null)selectionConsumer.accept(text);
        sendAccessibilityEvent(AccessibilityEvent.TYPE_VIEW_SELECTED);
    }
    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);if(model==null){canvas.drawText("Noch keine Messwerte",dp(12),dp(26),labels);return;}
        float margin=dp(12),font=labels.getTextSize();String maximum=PilotChartModel.number(model.scaleMaximum);
        left=Math.max(dp(42),labels.measureText(maximum)+dp(10));right=getWidth()-margin;top=dp(16)+font*2.7f;bottom=getHeight()-dp(18)-font*1.6f;
        if(right-left<dp(50)||bottom-top<dp(30))return;
        labels.setTextAlign(Paint.Align.LEFT);canvas.drawRect(left,dp(9),left+dp(10),dp(19),bars);canvas.drawText("kWh je Viertelstunde",left+dp(17),dp(16)+font*.25f,labels);
        canvas.drawText("Punkt: 0 · Strich: fehlender Wert",left,dp(20)+font*1.35f,labels);
        for(int i=0;i<3;i++){
            double value=model.scaleMaximum*i/2.0;float y=bottom-(float)(i/2.0)*(bottom-top);
            canvas.drawLine(left,y,right,y,grid);labels.setTextAlign(Paint.Align.RIGHT);canvas.drawText(PilotChartModel.number(value),left-dp(6),y+font*.3f,labels);
        }
        float width=(right-left)/model.count;
        for(int i=0;i<model.count;i++){
            PilotChartModel.Slot slot=model.slot(i);float x=left+(i+.5f)*width;
            if(slot.kwh==null){canvas.drawLine(x-width*.28f,bottom+dp(5),x+width*.28f,bottom+dp(5),gaps);continue;}
            if(slot.kwh==0){canvas.drawCircle(x,bottom,Math.max(dp(.8f),Math.min(width*.25f,dp(1.4f))),bars);continue;}
            float y=bottom-Math.max(.5f,(float)(slot.kwh/model.scaleMaximum)*(bottom-top)),half=Math.max(.4f,width*.36f);
            canvas.drawRect(x-half,y,x+half,bottom,bars);
        }
        if(selected>=0){float x=left+(selected+.5f)*width;canvas.drawLine(x,top,x,bottom,cursor);canvas.drawCircle(x,top,dp(2),cursor);}
        labels.setTextAlign(Paint.Align.LEFT);canvas.drawText("00:00",left,bottom+dp(15)+font*.7f,labels);
        labels.setTextAlign(Paint.Align.CENTER);canvas.drawText("12:00",left+(float)model.noonFraction*(right-left),bottom+dp(15)+font*.7f,labels);
        labels.setTextAlign(Paint.Align.RIGHT);canvas.drawText("24:00",right,bottom+dp(15)+font*.7f,labels);labels.setTextAlign(Paint.Align.LEFT);
    }
    @Override public boolean onTouchEvent(MotionEvent event){
        if(model==null)return super.onTouchEvent(event);
        if(!Float.isFinite(event.getX())||!Float.isFinite(event.getY()))return false;
        if(event.getAction()==MotionEvent.ACTION_DOWN){if(event.getX()<left||event.getX()>right||event.getY()<top||event.getY()>bottom+dp(10))return false;return true;}
        if(event.getAction()==MotionEvent.ACTION_UP){if(right>left)select(model.indexAt((event.getX()-left)/(right-left)));performClick();return true;}
        return event.getAction()==MotionEvent.ACTION_MOVE||super.onTouchEvent(event);
    }
    @Override public boolean performClick(){super.performClick();if(model!=null&&selected<0)select(0);return true;}
    @Override public boolean onKeyDown(int code,KeyEvent event){
        if(model!=null&&(code==KeyEvent.KEYCODE_DPAD_LEFT||code==KeyEvent.KEYCODE_DPAD_RIGHT)){
            select(selected<0?0:selected+(code==KeyEvent.KEYCODE_DPAD_RIGHT?1:-1));return true;
        }
        return super.onKeyDown(code,event);
    }
}
