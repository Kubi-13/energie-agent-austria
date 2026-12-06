package at.energieagent.austria.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

/** Additional opt-in: real Activity/document/adapter, no touch gestures, SAF, screenshots or process kill. */
final class MainActivitySmoke implements AutoCloseable {
    private static final String URL = "https://appassets.androidplatform.net/day.html";
    private static final String SUPPLIER = "SYNTHETIC-MAIN-ACTIVITY-ONLY";
    private static final String METER = "AT9999990000000000000000000001234";
    private final Instrumentation instrumentation;
    private final Context target;
    private final HouseholdV2Smoke fixture;
    private Activity activity;
    private WebView web;
    private Object oldBridge;

    MainActivitySmoke(Instrumentation instrumentation, Context target, HouseholdV2Smoke fixture) {
        this.instrumentation = instrumentation; this.target = target; this.fixture = fixture;
    }

    void verify(HouseholdV2Smoke.Reporter report) throws Exception {
        fixture.seedCanary();
        report.test("MainActivity first setup, session-only choice, encrypted save and reopen preserve isolated legacy data", () -> {
            launch();
            expectTrue("(()=>{try{return location.href==='" + URL + "'&&document.readyState==='complete'"
                + "&&!!document.querySelector('#android-welcome:not([hidden])')&&!document.querySelector('#local-navigation')"
                + "&&typeof EnergyAndroidHousehold.acquire==='function'&&typeof EnergyLocalStore.blank==='function'"
                + "&&typeof EnergyAndroidHost==='undefined'&&typeof HouseholdHost.read==='function'"
                + "&&JSON.parse(HouseholdHost.read()).value===null;}catch(e){return false;}})()");
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("document.querySelector('.el-app')?.getAttribute('data-setup-stage')==='1'"
                + "&&!!document.querySelector('#local-setup-photo:not(:disabled)')&&!!document.querySelector('#local-navigation[hidden]')"
                + "&&document.querySelector('#local-first-setup-step').textContent.includes('1 von 3')&&!document.body.textContent.includes('Musterstrom')", "main-first-local-connection");
            expectTrue("(()=>{document.querySelector('#local-advanced-view').click();return true;})()");
            awaitTrue("getComputedStyle(document.querySelector('#local-meter-operator')).display!=='none'", "main-first-local-manual-advanced");
            expectTrue("(()=>{document.querySelector('#local-setup-manual').click();return true;})()");
            expectTrue("(()=>{const list=document.querySelector('#local-meter-operator');list.value='wienernetze';"
                + "list.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#local-setup-enter-meter').click();return true;})()");
            awaitTrue("!!document.querySelector('#invoice-review:not([hidden])')", "main-first-setup-meter-review");
            expectTrue("(()=>{const meter=document.querySelector('#invoice-meter');meter.value='" + METER + "';"
                + "meter.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#invoice-confirm').click();"
                + "const save=document.querySelector('#invoice-save');if(save.disabled)return false;save.click();return true;})()");
            awaitTrue("!!document.querySelector('#local-first-setup-storage:not([hidden])')"
                + "&&!document.querySelector('#local-first-setup-keep').checked", "main-first-setup-storage");
            fixture.assertV2Empty();
            expectTrue("(()=>{document.querySelector('#local-first-setup-remember').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&!!document.querySelector('#local-navigation:not([hidden])')", "main-first-setup-session");
            fixture.assertV2Empty();
            verifyConnectionHints();
            fixture.assertV2Empty(); fixture.assertCanary();
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#local-household-leave-panel:not([hidden]) #local-household-confirm-leave:not(:disabled)')", "main-first-local-leave");
            expectTrue("(()=>{document.querySelector('#local-household-confirm-leave').click();return true;})()");
            awaitTrue("!!document.querySelector('#android-welcome:not([hidden])')", "main-first-local-welcome");
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("document.querySelector('.el-app')?.getAttribute('data-setup-stage')==='1'", "main-first-setup-repeat");
            expectTrue("(()=>{document.querySelector('#local-setup-skip').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-first-setup-review:not([hidden])')", "main-first-setup-skip-meter");
            expectTrue("(()=>{document.querySelector('#local-first-setup-confirm').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-first-setup-storage:not([hidden])')", "main-first-setup-storage-second");
            expectTrue("(()=>{document.querySelector('#local-first-setup-keep').click();document.querySelector('#local-first-setup-remember').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&JSON.parse(HouseholdHost.read()).value!==null", "main-first-setup-remembered");
            finishActivity();launch();
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')"
                + "&&!!document.querySelector('#local-first-setup[hidden]')", "main-first-setup-cold-reopen");
            expectTrue("(()=>{const checkbox=document.querySelector('#local-advanced-view');"
                + "if(checkbox.checked||!JSON.parse(JSON.parse(HouseholdHost.read()).value).settings.simpleView)return false;"
                + "checkbox.click();return true;})()");
            awaitTrue("document.querySelector('[data-simple-view=false]')&&JSON.parse(JSON.parse(HouseholdHost.read()).value).settings.simpleView===false", "main-own-advanced-saved");
            finishActivity();launch();
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&document.querySelector('#local-advanced-view').checked", "main-own-advanced-reopened");
            expectTrue("(()=>{const h=HouseholdHost,r=JSON.parse(h.read());return r.ok&&JSON.parse(h.remove(r.revision)).ok;})()");
            finishActivity();launch();
            fixture.assertV2Empty(); fixture.assertCanary();
        });
        report.test("MainActivity welcome, example, setup and encrypted backup rehearsal preserve synthetic v2 and drafts", () -> {
            expectTrue("(()=>{try{const lease=EnergyAndroidHousehold.acquire(),a=lease.storageAdapter;"
                + "if(a.read()!==null)return false;const data=EnergyLocalStore.blank();data.contract.supplier='" + SUPPLIER + "';"
                + "a.write(JSON.stringify(data));const ok=JSON.parse(a.read()).contract.supplier==='" + SUPPLIER + "';"
                + "lease.close();return ok;}catch(e){return false;}})()");
            String saved = fixture.syntheticStoredText();
            HouseholdV2Smoke.check(SUPPLIER.equals(new JSONObject(saved).getJSONObject("contract").getString("supplier")), "main-synthetic-store");
            // Explicit JS lifecycle notifications only; this is not an OS background/rotation test.
            expectTrue("(()=>{try{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'));"
                + "return !!document.querySelector('#android-welcome:not([hidden])')&&!document.querySelector('#local-navigation')"
                + "&&JSON.parse(JSON.parse(HouseholdHost.read()).value).contract.supplier==='" + SUPPLIER + "';"
                + "}catch(e){return false;}})()");
            HouseholdV2Smoke.check(saved.equals(fixture.syntheticStoredText()), "main-page-events-mutated-store");
            // Invoke the Activity callback that the system Back paths share. Use
            // programmatic controls and a synthetic draft, not a physical gesture.
            verifyGuidedRelease();
            HouseholdV2Smoke.check(saved.equals(fixture.syntheticStoredText()), "main-demo-release-mutated-store");
            finishActivity(); launch();
            openExampleOverview();
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&!!document.querySelector('#local-example-connection:not(:disabled)')", "main-example-entrance");
            awaitTrue("(()=>{const img=document.querySelector('#local-house-preview');return img?.naturalWidth>0&&img.getBoundingClientRect().height>0;})()", "main-example-house-image");
            verifyEnergyDiagram();
            expectTrue("(()=>{document.querySelector('#local-tab-contract').click();const panel=document.querySelector('#local-panel-contract');"
                + "return !panel.hidden&&panel.textContent.includes('Musterstrom')&&!panel.textContent.includes('" + SUPPLIER + "')&&!panel.querySelector('input,form');})()");
            HouseholdV2Smoke.check(saved.equals(fixture.syntheticStoredText()), "main-example-contract-mutated-store");
            expectTrue("(()=>{document.querySelector('#local-tab-agent').click();return !document.querySelector('#local-panel-agent').hidden;})()");
            expectTrue("(()=>{const toggle=document.querySelector('#local-advanced-view'),api=document.querySelector('#local-agent-api');"
                + "if(toggle.checked||getComputedStyle(api).display!=='none'||!toggle.closest('label').textContent.includes('Erweiterte Ansicht'))return false;"
                + "if(!(document.querySelector('#local-panel-agent').compareDocumentPosition(toggle)&Node.DOCUMENT_POSITION_FOLLOWING))return false;"
                + "toggle.click();return true;})()");
            awaitTrue("getComputedStyle(document.querySelector('#local-agent-api')).display!=='none'", "main-demo-advanced-visible");
            expectTrue("(()=>{const result=document.querySelector('#local-agent-sim-result'),before=result.textContent;"
                + "document.querySelector('#local-agent-shift').click();"
                + "return result.textContent!==before&&!!document.querySelector('#local-agent-simulation svg polyline')"
                + "&&document.querySelector('#local-agent-provider-portal').href==='https://api-portal.wienerstadtwerke.at/portal/auth/login';})()");
            expectTrue("(()=>{document.querySelector('#local-advanced-view').click();return true;})()");
            awaitTrue("getComputedStyle(document.querySelector('#local-agent-api')).display==='none'", "main-demo-advanced-hidden");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')", "main-agent-back");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#android-welcome:not([hidden])')&&!document.querySelector('#local-navigation')", "main-example-back");
            expectTrue("(()=>{const online=document.querySelector('#android-online-entry'),reset=document.querySelector('#android-online-recovery'),"
                + "community=document.querySelector('#android-community-entry');online.open=reset.open=community.open=true;"
                + "return !online.querySelector('input,form,a,button')&&!community.querySelector('input,form,a,button');})()");
            confirmExampleBackup();
            HouseholdV2Smoke.check(saved.equals(fixture.syntheticStoredText()), "main-backup-mutated-store");
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&!!document.querySelector('#local-navigation:not([hidden])')", "main-setup-entrance");
            expectTrue("(()=>{document.querySelector('#local-tab-data').click();const p=document.querySelector('#local-energy-sharing');"
                + "return !document.querySelector('#local-panel-data').hidden&&p.textContent.includes('April 2027')&&p.textContent.includes('April 2028');})()");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#android-welcome:not([hidden])')", "main-setup-back");
            expectTrue("(()=>{document.querySelector('#android-welcome-backup').click();return true;})()");
            awaitTrue("!!document.querySelector('#backup-import:not([hidden])')", "main-household-backup-file");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#android-welcome:not([hidden])')", "main-household-restore-cancelled");
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-close-household:not(:disabled)')", "main-own-mount");
            expectTrue("(()=>{document.querySelector('#local-tab-contract').click();"
                + "const field=document.querySelector('#local-contract-supplier');field.value='SYNTHETIC-DRAFT';"
                + "field.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#local-household-leave-panel:not([hidden])')", "main-back-confirmation");
            expectTrue("(()=>{document.querySelector('#local-household-cancel-leave').click();"
                + "document.querySelector('#local-tab-contract').click();"
                + "return document.querySelector('#local-contract-supplier').value==='SYNTHETIC-DRAFT';})()");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#local-household-leave-panel:not([hidden])')", "main-back-repeat");
            expectTrue("(()=>{document.querySelector('#local-household-confirm-leave').click();return true;})()");
            awaitTrue("!!document.querySelector('#android-welcome:not([hidden])')", "main-own-back-welcome");
            openExampleOverview();
            awaitTrue("!!document.querySelector('#local-open-household:not(:disabled)')", "main-back-demo");
            expectTrue("(()=>{document.querySelector('#local-tab-contract').click();document.querySelector('#local-open-own-contract').click();return true;})()");
            awaitTrue("(()=>{const panel=document.querySelector('#local-panel-contract');"
                + "return !!panel&&!panel.hidden&&panel.querySelector('#local-contract-supplier')?.value==='" + SUPPLIER + "';})()", "main-own-contract-entry");
            expectTrue("(()=>{document.querySelector('#local-tab-overview').click();return true;})()");
            awaitTrue("(()=>{if(!document.querySelector('#local-advanced-view').checked){"
                + "const entry=document.querySelector('#local-own-entry');return !!entry&&!entry.hidden;}"
                + "const img=document.querySelector('#local-house-empty-preview');return img?.naturalWidth>0&&img.getBoundingClientRect().height>0;})()", "main-own-empty-view-mode");
            instrumentation.runOnMainSync(activity::onBackPressed);
            awaitTrue("!!document.querySelector('#local-open-household:not(:disabled)')", "main-return-to-demo");
            verifyContractOcr();
            HouseholdV2Smoke.check(saved.equals(fixture.syntheticStoredText()), "main-contract-ocr-mutated-store");
            HouseholdV2Smoke.check(saved.equals(fixture.syntheticStoredText()), "main-back-mutated-store");
            fixture.assertCanary();
        });
        report.test("MainActivity restart restores explicitly confirmed local connection, clears camera handoff and keeps demo isolated", () -> {
            String saved = fixture.syntheticStoredText();
            oldBridge = field(activity, "household");
            String staleRevision = fixture.reply(oldBridge, "read").getString("revision");
            confirmSyntheticConnection();
            String confirmed = fixture.syntheticStoredText();
            JSONObject expected = new JSONObject(saved);
            expected.put("invoiceSetup", new JSONObject().put("meterId", METER).put("operatorId", "wienernetze"));
            expected.getJSONObject("settings").put("simpleView", false);
            HouseholdV2Smoke.check(expected.toString().equals(new JSONObject(confirmed).toString()), "main-local-confirmation-other-fields-changed");
            finishWithSyntheticCameraPhoto();
            HouseholdV2Smoke.check(!fixture.reply(oldBridge, "read").getBoolean("ok")
                && !fixture.reply(oldBridge, "write", "stale-main", staleRevision).getBoolean("ok")
                && !fixture.reply(oldBridge, "remove", staleRevision).getBoolean("ok"), "main-finish-did-not-revoke");
            launch();
            openExampleOverview();
            expectTrue("!document.querySelector('#local-previous-setup-open')&&!document.body.textContent.includes('" + METER + "')");
            HouseholdV2Smoke.check(confirmed.equals(fixture.syntheticStoredText()), "main-demo-reopen-mutated-local-connection");
            finishActivity(); launch();
            expectTrue("(()=>{document.querySelector('#android-welcome-setup').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')", "main-confirmed-local-own-entry");
            expectTrue("(()=>{const r=JSON.parse(HouseholdHost.read()),data=r.ok&&JSON.parse(r.value);"
                + "return data&&data.contract.supplier==='" + SUPPLIER + "'&&data.invoiceSetup.meterId==='" + METER + "'"
                + "&&data.invoiceSetup.operatorId==='wienernetze';})()");
            expectTrue("(()=>{document.querySelector('#local-tab-data').click();return true;})()");
            awaitTrue("document.querySelector('#local-confirmed-meter')?.textContent.includes('" + METER + "')"
                + "&&document.querySelector('#local-confirmed-operator')?.textContent.includes('Wiener Netze')", "main-confirmed-local-fields-reopened");
            HouseholdV2Smoke.check(confirmed.equals(fixture.syntheticStoredText()), "main-local-reopen-mutated-store");
            fixture.closeBridge(oldBridge);
            expectTrue("(()=>{try{const h=HouseholdHost,r=JSON.parse(h.read());return r.ok&&JSON.parse(h.remove(r.revision)).ok"
                + "&&JSON.parse(h.read()).value===null;}catch(e){return false;}})()");
            finishActivity();
            fixture.assertV2Empty(); fixture.assertCanary();
        });
        report.test("MainActivity native Wiener-Netze example confirms a meter, analyzes values and revokes on restart", () -> {
            launch();
            Object oldExampleBridge = field(activity, "wienerNetze");
            openExampleOverview();
            awaitTrue("!!document.querySelector('#local-tab-data')", "main-wn-example-mount");
            expectTrue("(()=>{document.querySelector('#local-tab-data').click();return true;})()");
            awaitTrue("!!document.querySelector('#local-wn-example-start:not([hidden]):not(:disabled)')", "main-wn-start");
            expectTrue("(()=>{document.querySelector('#local-wn-example-start').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-example-meter')?.options.length===3", "main-wn-meter-list");
            expectTrue("(()=>{const s=document.querySelector('#local-wn-example-meter');s.value=s.options[1].value;"
                + "s.dispatchEvent(new Event('change',{bubbles:true}));"
                + "const c=document.querySelector('#local-wn-example-consent');"
                + "return !c.checked&&document.querySelector('#local-wn-example-confirm').disabled;})()");
            fixture.assertV2Empty(); fixture.assertCanary();
            expectTrue("(()=>{document.querySelector('#local-wn-example-consent').click();"
                + "document.querySelector('#local-wn-example-confirm').click();return true;})()");
            awaitTrue("(()=>{const r=document.querySelector('#local-wn-example-read');return !!r&&!r.disabled&&!r.parentElement.hidden;})()", "main-wn-confirmed");
            expectTrue("(()=>{document.querySelector('#local-wn-access').open=true;"
                + "return document.querySelector('#local-wn-access-status').textContent.includes('gespeichert')"
                + "&&!document.querySelector('#local-wn-access-save').disabled;})()");
            expectTrue("(()=>{document.querySelector('#local-wn-access-save').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-access-save')?.disabled&&document.querySelector('#local-wn-example-status')?.textContent.includes('bestätigt')", "main-wn-access-save");
            expectTrue("(()=>{document.querySelector('#local-wn-example-read').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-example-status')?.textContent.includes('sind geladen')", "main-wn-read");
            expectTrue("(()=>{document.querySelector('#local-tab-overview').click();"
                + "const days=document.querySelector('#local-day');return days?.options.length===7"
                + "&&/^(23|24|25)\\s*kWh$/.test(document.querySelector('#local-total').textContent.trim());})()");
            expectTrue("(()=>{const days=document.querySelector('#local-day');days.value=days.options[6].value;"
                + "days.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
            awaitTrue("document.querySelector('#local-day')?.selectedIndex===6", "main-wn-history-select");
            expectTrue("(()=>{document.querySelector('#local-tab-agent').click();"
                + "return document.querySelector('#local-insights').textContent.includes('Viertelstunden');})()");
            fixture.assertV2Empty(); fixture.assertCanary();
            finishActivity();
            JSONObject closed = new JSONObject((String) method(oldExampleBridge.getClass(), "beginExample").invoke(oldExampleBridge));
            HouseholdV2Smoke.check(!closed.getBoolean("ok"), "main-wn-closed-bridge");
            launch();
            openExampleOverview();
            awaitTrue("!!document.querySelector('#local-tab-data')", "main-wn-reopen");
            expectTrue("(()=>{document.querySelector('#local-tab-data').click();"
                + "const read=document.querySelector('#local-wn-example-read');"
                + "return !!document.querySelector('#local-wn-example-start:not(:disabled)')"
                + "&&!!read&&(read.disabled||read.parentElement.hidden);})()");
            expectTrue("(()=>{document.querySelector('#local-wn-example-start').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-example-meter')?.options.length===3", "main-wn-reopen-list");
            expectTrue("(()=>{const s=document.querySelector('#local-wn-example-meter');s.value=s.options[1].value;"
                + "s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#local-wn-example-consent').click();"
                + "document.querySelector('#local-wn-example-confirm').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-access-save')?.disabled&&document.querySelector('#local-wn-access-status')?.textContent.includes('gespeichert')", "main-wn-access-reopen");
            expectTrue("(()=>{document.querySelector('#local-wn-access').open=true;document.querySelector('#local-wn-access-clear').click();"
                + "return !document.querySelector('#local-wn-access-clear-confirmation').hidden;})()");
            expectTrue("(()=>{document.querySelector('#local-wn-access-clear-confirm').click();return true;})()");
            awaitTrue("!document.querySelector('#local-wn-access-save')?.disabled&&document.querySelector('#local-wn-example-status')?.textContent.includes('bestätigt entfernt')", "main-wn-access-clear");
            finishActivity();
            fixture.assertV2Empty(); fixture.assertCanary();
        });
        report.test("MainActivity persists seven encrypted example days, reopens, pauses and confirms history deletion", () -> {
            launch(); connectNativeHistoryExample();
            expectTrue("(()=>{document.querySelector('#local-wn-history').open=true;document.querySelector('#local-wn-history-enable').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-history-count')?.textContent.startsWith('7 ')&&!document.querySelector('#local-wn-history-pause')?.disabled", "main-history-enable-seven");
            expectTrue("(()=>{document.querySelector('#local-tab-overview').click();return document.querySelector('#local-day')?.options.length===7;})()");
            fixture.assertV2Empty(); fixture.assertCanary(); finishActivity();
            launch(); connectNativeHistoryExample();
            awaitTrue("document.querySelector('#local-wn-history-count')?.textContent.startsWith('7 ')&&!document.querySelector('#local-wn-history-pause')?.disabled", "main-history-reopen-seven");
            expectTrue("(()=>{document.querySelector('#local-wn-history').open=true;document.querySelector('#local-wn-history-pause').click();return true;})()");
            awaitTrue("document.querySelector('#local-wn-history-pause')?.disabled&&!document.querySelector('#local-wn-history-enable')?.disabled&&document.querySelector('#local-wn-history-count')?.textContent.startsWith('7 ')", "main-history-pause-preserves");
            expectTrue("(()=>{document.querySelector('#local-wn-history-clear').click();return !document.querySelector('#local-wn-history-clear-confirmation').hidden;})()");
            expectTrue("(()=>{document.querySelector('#local-wn-history-clear-confirm').click();return true;})()");
            awaitTrue("!document.querySelector('#local-wn-history-enable')?.disabled&&document.querySelector('#local-wn-history-count')?.textContent.startsWith('Ohne gespeicherte')", "main-history-clear");
            finishActivity(); fixture.assertV2Empty(); fixture.assertCanary();
        });
    }

    private void verifyConnectionHints() throws Exception {
        expectTrue("(()=>{document.querySelector('#local-tab-data').click();document.querySelector('#local-meter-check').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-readiness')&&document.querySelector('#local-readiness-meter').textContent.includes('bestätigt')", "main-readiness-confirmed-point");
        expectTrue("(()=>{const d=document.querySelector('#local-readiness-details');d.open=true;"
            + "for(const [id,value] of [['interval','quarter-hour'],['delivery','month'],['device','IME']]){const s=document.querySelector('#local-readiness-'+id);s.value=value;s.dispatchEvent(new Event('change',{bubbles:true}));}"
            + "return document.querySelector('#local-readiness').dataset.readiness==='prepared'"
            + "&&document.querySelector('#local-readiness-timing').textContent.includes('Monat')"
            + "&&document.querySelector('#local-readiness-note').textContent.includes('keine Datenfreigabe');})()");
        expectTrue("(()=>{const s=document.querySelector('#local-readiness-device');s.value='IMS';s.dispatchEvent(new Event('change',{bubbles:true}));"
            + "return document.querySelector('#local-readiness').dataset.readiness==='conflicting-details'"
            + "&&document.querySelector('#local-readiness-values').textContent.includes('Widerspr');})()");
        expectTrue("(()=>{document.querySelector('#local-meter-back').click();const s=document.querySelector('#local-meter-operator');"
            + "s.value='netz-noe';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#local-meter-check').click();"
            + "return document.querySelector('#local-readiness').dataset.readiness==='needs-meter'"
            + "&&document.querySelector('#local-readiness-meter').textContent.includes('Zuordnung')"
            + "&&document.querySelector('#local-readiness-interval').value==='unknown'"
            + "&&!document.querySelector('#local-meter-portal');})()");
        expectTrue("(()=>{document.querySelector('#local-meter-back').click();const s=document.querySelector('#local-meter-operator');"
            + "s.value='wienernetze';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#local-meter-check').click();"
            + "return document.querySelector('#local-readiness').dataset.readiness==='needs-details'"
            + "&&document.querySelector('#local-readiness-device').value==='unknown';})()");
        expectTrue("(()=>{document.querySelector('#local-tab-overview').click();return true;})()");
    }

    private void verifyGuidedRelease() throws Exception {
        expectTrue("(()=>{document.querySelector('#android-welcome-example').click();return true;})()");
        awaitTrue("document.querySelector('.el-app')?.getAttribute('aria-busy')==='false'&&!!document.querySelector('#local-demo-next:not(:disabled)')", "main-release-start");
        expectTrue("(()=>{document.querySelector('#local-demo-next').click();document.querySelector('#local-demo-confirm').click();document.querySelector('#local-demo-confirm-next').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-demo-portal:not([hidden])')&&document.querySelector('#local-demo-approval-status').textContent.includes('Wartet')", "main-release-waiting");
        expectTrue("(()=>{if(!document.querySelector('#local-demo-open-overview').hidden)return false;document.querySelector('#local-demo-approval-reject').click();return true;})()");
        awaitTrue("document.querySelector('#local-demo-approval-status').textContent.includes('Abgelehnt')&&!document.querySelector('#local-demo-confirm-next').disabled", "main-release-rejected");
        expectTrue("(()=>{document.querySelector('#local-demo-confirm-next').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-demo-portal:not([hidden])')&&!document.querySelector('#local-demo-approval-grant').disabled", "main-release-retry");
        expectTrue("(()=>{document.querySelector('#local-demo-approval-grant').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-demo-open-overview:not([hidden]):not(:disabled)')&&document.querySelector('#local-demo-step').textContent.includes('3 von 3')", "main-release-granted");
        expectTrue("(()=>{document.querySelector('#local-demo-open-overview').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&!!document.querySelector('#local-navigation:not([hidden])')", "main-release-overview");
    }

    private void openExampleOverview() throws Exception {
        expectTrue("(()=>{if(!document.querySelector('#android-welcome').hidden)document.querySelector('#android-welcome-example').click();return true;})()");
        awaitTrue("document.querySelector('.el-app')?.getAttribute('aria-busy')==='false'"
            + "&&(!!document.querySelector('#local-demo-skip:not(:disabled)')||!!document.querySelector('#local-navigation:not([hidden])'))", "main-demo-mount");
        expectTrue("(()=>{const skip=document.querySelector('#local-demo-skip');if(skip&&!skip.closest('[hidden]'))skip.click();return true;})()");
        awaitTrue("!!document.querySelector('#local-navigation:not([hidden])')&&!!document.querySelector('#local-panel-overview:not([hidden])')", "main-demo-overview");
    }

    private void connectNativeHistoryExample() throws Exception {
        openExampleOverview();
        awaitTrue("!!document.querySelector('#local-tab-data')", "main-history-mount");
        expectTrue("(()=>{document.querySelector('#local-tab-data').click();document.querySelector('#local-wn-example-start').click();return true;})()");
        awaitTrue("document.querySelector('#local-wn-example-meter')?.options.length===3", "main-history-list");
        expectTrue("(()=>{const s=document.querySelector('#local-wn-example-meter');s.value=s.options[1].value;s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#local-wn-example-consent').click();document.querySelector('#local-wn-example-confirm').click();return true;})()");
        awaitTrue("!document.querySelector('#local-wn-example-read')?.disabled&&!document.querySelector('#local-wn-history')?.hidden", "main-history-confirmed");
    }

    private void verifyContractOcr() throws Exception {
        openExampleOverview();
        // The system image picker is substituted with an invented contract image.
        // The actual bundled OCR worker and the installed contract screen process it.
        expectTrue("(()=>{const original=EnergyInvoicePlatform;window.__eaaTestInvoicePlatform=original;"
            + "EnergyInvoicePlatform={...original,capture:()=>new Promise(resolve=>{"
            + "const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=420;"
            + "const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1200,420);"
            + "ctx.fillStyle='black';ctx.font='42px sans-serif';"
            + "['Stromvertrag','Stromanbieter: Musterstrom AG','Tarif: Beispiel Fix','Vertragsnummer: EAA-1234'].forEach((line,i)=>ctx.fillText(line,50,70+i*81));"
            + "canvas.toBlob(resolve,'image/png');})};"
            + "document.querySelector('#local-tab-contract').click();"
            + "document.querySelector('#local-open-own-contract-scan').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-contract-scan-host:not([hidden]) #contract-ocr-camera')", "main-contract-ocr-open");
        expectTrue("(()=>{document.querySelector('#contract-ocr-file').click();return true;})()");
        awaitTrue("!!document.querySelector('#contract-ocr-review:not([hidden]) #contract-ocr-tariff')", "main-contract-ocr-result");
        expectTrue("(()=>{const supplier=document.querySelector('#contract-ocr-supplier'),tariff=document.querySelector('#contract-ocr-tariff');"
            + "if(!supplier||supplier.checked||!tariff.parentElement.textContent.includes('Beispiel Fix'))return false;"
            + "if(!tariff.checked)tariff.click();document.querySelector('#contract-ocr-apply').click();return true;})()");
        expectTrue("(()=>{EnergyInvoicePlatform=window.__eaaTestInvoicePlatform;delete window.__eaaTestInvoicePlatform;"
            + "return !document.querySelector('#local-contract-form').hidden"
            + "&&document.querySelector('#local-contract-tariff').value==='Beispiel Fix'"
            + "&&document.querySelector('#local-contract-supplier').value==='" + SUPPLIER + "';})()");
        instrumentation.runOnMainSync(activity::onBackPressed);
        awaitTrue("!!document.querySelector('#local-household-leave-panel:not([hidden])')", "main-contract-ocr-unsaved");
        expectTrue("(()=>{document.querySelector('#local-household-confirm-leave').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-open-household:not(:disabled)')", "main-contract-ocr-return");
    }

    private void verifyEnergyDiagram() throws Exception {
        expectTrue("(()=>{document.querySelector('#local-advanced-view').click();return true;})()");
        awaitTrue("getComputedStyle(document.querySelector('#local-open-wall')).display!=='none'", "main-show-energy-flow");
        expectTrue("(()=>{document.querySelector('#local-open-wall').click();"
            + "const slider=document.querySelector('#local-wall-time-slider');slider.value='48';slider.dispatchEvent(new Event('input',{bubbles:true}));"
            + "return !document.querySelector('#local-wall').hidden&&document.querySelector('#local-wall-line-battery').dataset.direction==='down'"
            + "&&document.querySelector('#local-wall-battery-status').textContent.includes('Lädt');})()");
        expectTrue("(()=>{const slider=document.querySelector('#local-wall-time-slider');slider.value='74';slider.dispatchEvent(new Event('input',{bubbles:true}));"
            + "if(document.querySelector('#local-wall-line-battery').dataset.direction!=='up')return false;"
            + "document.querySelector('#local-wall-node-grid').click();document.querySelector('#local-wall-use-battery').click();"
            + "return document.querySelector('#local-wall-flow-detail-title').textContent.includes('Stromnetz')"
            + "&&document.querySelector('#local-wall-battery').textContent==='Aus'"
            + "&&document.querySelector('#local-wall-grid-status').textContent==='Bezug aus dem Netz';})()");
        expectTrue("(()=>{document.querySelector('#local-wall-close').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-panel-overview:not([hidden])')&&!!document.querySelector('#local-wall[hidden]')", "main-energy-flow-back");
        expectTrue("(()=>{document.querySelector('#local-advanced-view').click();return true;})()");
        awaitTrue("getComputedStyle(document.querySelector('#local-open-wall')).display==='none'", "main-energy-flow-simple");
    }

    private void confirmExampleBackup() throws Exception {
        // Simulate file selection; the installed WebView still runs the actual crypto,
        // preview and explicit confirmation. No OS document or shared storage is used.
        expectTrue("(()=>{const original=EnergyBackupPlatform;const fixture={original};window.__eaaTestBackup=fixture;"
            + "EnergyBackupPlatform={files:{open:async()=>fixture.file,save:original.files.save}};"
            + "(async()=>{fixture.code=await EnergyBackupCrypto.createCode();"
            + "fixture.file=await EnergyBackupCrypto.seal(EnergyBackupData.example(Date.now()),fixture.code);})();"
            + "document.querySelector('#android-welcome-backup').click();return true;})()");
        // The demo's single backup entry now deliberately targets only history.
        // A household practice file therefore uses neutral welcome type detection.
        awaitTrue("!!window.__eaaTestBackup.file&&!!document.querySelector('#backup-import:not([hidden])')", "main-backup-example-ready");
        expectTrue("(()=>{document.querySelector('#backup-file').click();return true;})()");
        awaitTrue("!!document.querySelector('#backup-unlock:not([hidden])')", "main-backup-example-code");
        expectTrue("(()=>{const input=document.querySelector('#backup-unlock-code');input.value=__eaaTestBackup.code;"
            + "input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#backup-open').click();return true;})()");
        awaitTrue("!!document.querySelector('#backup-review:not([hidden])')", "main-backup-example-review");
        expectTrue("(()=>{const button=document.querySelector('#backup-commit'),check=document.querySelector('#backup-confirm');"
            + "if(!button.disabled)return false;check.click();button.click();return true;})()");
        awaitTrue("!!document.querySelector('#backup-done:not([hidden])')&&document.querySelector('#backup-done-text').textContent.includes('getrennten Übung')", "main-backup-example-done");
        expectTrue("(()=>{EnergyBackupPlatform=__eaaTestBackup.original;delete window.__eaaTestBackup;return true;})()");
        instrumentation.runOnMainSync(activity::onBackPressed);
        awaitTrue("!!document.querySelector('#android-welcome:not([hidden])')&&!document.querySelector('#backup-view')", "main-backup-back");
    }

    private void confirmSyntheticConnection() throws Exception {
        // Confirm only inside the explicit local household. The demo has no personal invoice adapter.
        fixture.assertCanary();
        openExampleOverview();
        expectTrue("(()=>{document.querySelector('#local-open-household').click();return true;})()");
        awaitTrue("!!document.querySelector('#local-close-household:not(:disabled)')", "main-onboarding-own-entry");
        expectTrue("(()=>{document.querySelector('#local-tab-data').click();const advanced=document.querySelector('#local-advanced-view');if(!advanced.checked)advanced.click();return true;})()");
        awaitTrue("!!document.querySelector('#local-example-connection:not(:disabled)')", "main-onboarding-entrance");
        expectTrue("(()=>{document.querySelector('#local-example-connection').click();const s=document.querySelector('#local-meter-operator');"
            + "s.value='wienernetze';s.dispatchEvent(new Event('change',{bubbles:true}));"
            + "document.querySelector('#local-setup-enter-meter').click();return true;})()");
        awaitTrue("!!document.querySelector('#invoice-review:not([hidden])')", "main-onboarding-review");
        expectTrue("(()=>{const m=document.querySelector('#invoice-meter');m.value='" + METER + "';"
            + "m.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#invoice-confirm').click();"
            + "const save=document.querySelector('#invoice-save');if(save.disabled)return false;save.click();return true;})()");
        awaitTrue("!!document.querySelector('#invoice-done:not([hidden])')", "main-onboarding-save");
    }

    private void finishWithSyntheticCameraPhoto() throws Exception {
        Class<?> type = target.getClassLoader().loadClass("at.energieagent.austria.InvoiceCapture");
        Class<?> ticketType = target.getClassLoader().loadClass(type.getName() + "$Ticket");
        Field process = type.getDeclaredField("PROCESS"); process.setAccessible(true);
        Object handoff = process.get(null);
        Method begin = method(type, "begin"), attach = method(type, "attach", String.class);
        Method offer = method(type, "offer", ticketType, byte[].class);
        Method take = method(type, "take", ticketType), cancel = method(type, "cancel", ticketType);
        Object bridge = field(activity, "invoiceImages");
        Field owner = bridge.getClass().getDeclaredField("capture"); owner.setAccessible(true);
        HouseholdV2Smoke.check(owner.get(bridge) == null, "main-unexpected-camera-request");
        Object ticket = begin.invoke(handoff);
        byte[] image = {1, 2, 3, 4}; // Non-image test bytes. No camera, permission or file is used.
        try {
            String token = (String) field(ticket, "token");
            HouseholdV2Smoke.check(attach.invoke(handoff, token) == ticket
                && attach.invoke(handoff, token) == null, "main-camera-claimed-twice");
            HouseholdV2Smoke.check(Boolean.TRUE.equals(offer.invoke(handoff, ticket, image)), "main-camera-fixture-offer");
            owner.set(bridge, ticket);
            finishActivity();
            HouseholdV2Smoke.check(take.invoke(handoff, ticket) == null
                && Arrays.equals(image, new byte[4]) && attach.invoke(handoff, token) == null, "main-camera-cleanup");
        } finally {
            cancel.invoke(handoff, ticket);
            Arrays.fill(image, (byte) 0);
        }
    }

    private static Method method(Class<?> type, String name, Class<?>... parameters) throws Exception {
        Method method = type.getDeclaredMethod(name, parameters);
        method.setAccessible(true);
        return method;
    }

    private void launch() throws Exception {
        HouseholdV2Smoke.check(activity == null, "main-already-open");
        Intent intent = new Intent(Intent.ACTION_MAIN).setClassName(target.getPackageName(), "at.energieagent.austria.MainActivity")
            .addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        activity = instrumentation.startActivitySync(intent);
        HouseholdV2Smoke.check(activity != null && activity.getClass().getName().equals("at.energieagent.austria.MainActivity"), "main-start-failed");
        AtomicReference<Throwable> failure = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> {
            try {
                web = (WebView) field(activity, "web"); HouseholdV2Smoke.check(web != null, "main-webview-missing");
                WebSettings settings = web.getSettings();
                HouseholdV2Smoke.check(settings.getJavaScriptEnabled() && settings.getBlockNetworkLoads()
                    && !settings.getAllowFileAccess() && !settings.getAllowContentAccess()
                    && !settings.getDomStorageEnabled() && !settings.getDatabaseEnabled()
                    && (activity.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE) != 0, "main-webview-isolation");
            } catch (Throwable error) { failure.set(error); }
        });
        HouseholdV2Smoke.check(failure.get() == null, "main-webview-inspection");
        long deadline = SystemClock.uptimeMillis() + 20000;
        while (SystemClock.uptimeMillis() < deadline) {
            if (evaluate("(()=>{try{return document.readyState==='complete'&&typeof EnergyAndroidHousehold==='object'"
                + "&&!!document.getElementById('day-root')&&document.getElementById('day-root').childElementCount>0;}catch(e){return false;}})()")) return;
            Thread.sleep(50);
        }
        throw new HouseholdV2Smoke.FixedFailure("main-document-timeout");
    }
    private void expectTrue(String script) throws Exception {
        int line = 0;
        for (StackTraceElement frame : new Throwable().getStackTrace()) {
            if (frame.getClassName().equals(MainActivitySmoke.class.getName()) && !frame.getMethodName().equals("expectTrue")) {line = frame.getLineNumber();break;}
        }
        // Only a fixed source line enters diagnostics; never log evaluated script, user data or native replies.
        HouseholdV2Smoke.check(evaluate(script), "main-js-contract-L" + line);
    }
    private void awaitTrue(String script, String failure) throws Exception {
        long deadline = SystemClock.uptimeMillis() + 10000;
        while (SystemClock.uptimeMillis() < deadline) {
            if (evaluate(script)) return;
            Thread.sleep(50);
        }
        throw new HouseholdV2Smoke.FixedFailure(failure);
    }
    private boolean evaluate(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1); AtomicReference<String> result = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> web.evaluateJavascript(script, value -> { result.set(value); done.countDown(); }));
        HouseholdV2Smoke.check(done.await(10, TimeUnit.SECONDS), "main-js-timeout");
        return "true".equals(result.get());
    }
    private static Object field(Object owner, String name) throws Exception {
        Field field = owner.getClass().getDeclaredField(name); field.setAccessible(true); return field.get(owner);
    }
    private void finishActivity() {
        if (activity == null) return;
        Activity closing = activity;
        instrumentation.runOnMainSync(closing::finish);
        instrumentation.waitForIdleSync();
        activity = null; web = null;
    }
    @Override public void close() throws Exception { finishActivity(); }
}
