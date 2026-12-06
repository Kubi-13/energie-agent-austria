package at.energieagent.austria.smoke;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Test-only, unattached WebView. Loads public installed catalog/core assets and ContentPolicy.
 * Its document is a fixed fixture, NOT the app UI. No Activity, native bridge,
 * household storage, screenshots, debugging, external destinations or DOM inspection.
 */
final class CatalogWebViewSmoke implements AutoCloseable {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private static final String START = ORIGIN + "day.html";
    private static final String DIRECTORY = "modules/operator-directory.js";
    private static final String CATALOG = "modules/meter-catalog.js";
    private static final Set<String> CORE_ASSETS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
        "modules/day-analysis.js", "modules/comfort-analysis.js", "modules/source-registry.js", "modules/local-store.js", "modules/local-service.js")));
    private static final String DENIED = "modules/day-client.js";
    private static final String QUERY = DIRECTORY + "?x=1";
    private static final long TIMEOUT_MS = 8000;
    private static final String CSP = "default-src 'none'; script-src 'self'; connect-src 'none'; "
        + "frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; "
        + "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private static final String DOCUMENT = "<!doctype html><html><head><meta charset=\"utf-8\">"
        + "<script defer src=\"modules/day-analysis.js\"></script>"
        + "<script defer src=\"modules/comfort-analysis.js\"></script>"
        + "<script defer src=\"modules/source-registry.js\"></script>"
        + "<script defer src=\"modules/local-store.js\"></script>"
        + "<script defer src=\"modules/local-service.js\"></script>"
        + "<script defer src=\"modules/operator-directory.js\"></script>"
        + "<script defer src=\"modules/meter-catalog.js\"></script></head><body></body></html>";
    private final Context target;
    private final Method asset;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean closed = new AtomicBoolean();
    private final AtomicBoolean broken = new AtomicBoolean();
    private final AtomicBoolean directoryLoaded = new AtomicBoolean();
    private final AtomicInteger catalogLoads = new AtomicInteger();
    private final Set<String> coreLoaded = Collections.synchronizedSet(new HashSet<>());
    private final AtomicBoolean missingBlocked = new AtomicBoolean();
    private final AtomicBoolean queryBlocked = new AtomicBoolean();
    private final AtomicInteger unexpectedRequests = new AtomicInteger();
    private final CountDownLatch pageReady = new CountDownLatch(1);
    private WebView web; // Accessed only on the main thread.
    private String runtime;

    CatalogWebViewSmoke(Context target) throws Exception {
        this.target = target;
        asset = target.getClassLoader().loadClass("at.energieagent.austria.ContentPolicy")
            .getMethod("asset", String.class, String.class);
    }

    void verifyCatalog() throws Exception {
        onMain(() -> {
            if (closed.get()) return;
            WebView.setWebContentsDebuggingEnabled(false);
            web = new WebView(target);
            web.setSaveEnabled(false);
            web.setSaveFromParentEnabled(false);
            WebSettings settings = web.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(false);
            settings.setDatabaseEnabled(false);
            settings.setSaveFormData(false);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
            settings.setBlockNetworkLoads(true);
            settings.setGeolocationEnabled(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false);
            settings.setSupportMultipleWindows(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setSafeBrowsingEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            CookieManager.getInstance().setAcceptCookie(false);
            CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
            web.setWebChromeClient(new WebChromeClient() {
                @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
                @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                    callback.invoke(origin, false, false);
                }
            });
            web.setWebViewClient(new WebViewClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    return response(request);
                }
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }
                @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return true; }
                @Override public void onPageFinished(WebView view, String url) {
                    if (!START.equals(url)) broken.set(true);
                    pageReady.countDown();
                }
                @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    broken.set(true); pageReady.countDown(); return true;
                }
            });
            PackageInfo provider = WebView.getCurrentWebViewPackage();
            require(provider != null && publicVersion(provider.packageName) && publicVersion(provider.versionName), "webview-version-unavailable");
            runtime = "Android API " + Build.VERSION.SDK_INT + "; WebView " + provider.packageName + " " + provider.versionName;
            require(settings.getBlockNetworkLoads() && !settings.getDomStorageEnabled()
                && !settings.getAllowFileAccess() && !settings.getAllowContentAccess(), "webview-settings-changed");
            web.loadUrl(START);
        });
        require(pageReady.await(TIMEOUT_MS, TimeUnit.MILLISECONDS) && !broken.get(), "webview-document-timeout");
        require(directoryLoaded.get() && catalogLoads.get() == 1, "webview-installed-assets-not-loaded");
        // Only a boolean leaves the engine. All inputs are fixed public catalog examples.
        expectTrue("(() => { try {"
            + "const d=globalThis.EnergyOperatorDirectory,c=globalThis.EnergyMeterCatalog;"
            + "if(typeof globalThis.EnergyAndroidHost!=='undefined'||!d||!c||d.entries.length!==117||d.complete!==false||d.checkedAt!=='2026-12-04'||typeof c.checkAvailability!=='function')return false;"
            + "const base=c.searchOperators(),ids=r=>r.choices.map(x=>x.id).sort().join('|');"
            + "if(base.matchedCount!==117||base.choices.length!==119||base.choices[0].id!=='unknown'||base.choices.at(-1).id!=='other'||c.regions().length!==10)return false;"
            + "if(c.searchOperators({query:'IKB',regionId:'tirol'}).choices.map(x=>x.id).join('|')!=='unknown|ikb|other')return false;"
            + "if(!c.regions().every(r=>{const s=c.searchOperators({regionId:r.id});return ids(s)===ids(base)&&s.complete===false&&(r.id==='all'?s.prioritizedCount===0:s.prioritizedCount>0);}))return false;"
            + "if(c.searchOperators({query:' EVN ',regionId:'wien'}).choices.map(x=>x.id).join('|')!=='unknown|netz-noe|other')return false;"
            + "if(ids(c.searchOperators({query:'Netz NÖ'}))!==ids(c.searchOperators({query:'netz noe'})))return false;"
            + "if(c.searchOperators({query:'garantiertnichtvorhanden'}).matchedCount!==0)return false;"
            + "if(!base.choices.every(x=>{const a=c.assess({operatorId:x.id,platform:'android',apiAvailable:true}),v=c.checkAvailability({operatorId:x.id,platform:'android',apiAvailable:true});"
            + "return a.connectionConfirmed===false&&!a.routes.some(r=>r.action==='api')&&(x.id==='wienernetze'||!a.routes.some(r=>r.action))"
            + "&&v.canImport===false&&v.connectionConfirmed===false&&v.portalUrl===null&&v.checkKind==='bundled-app-capabilities'&&Object.isFrozen(v)&&v.nextAction===(x.id==='unknown'?'choose':'demo');}))return false;"
            + "if(c.checkAvailability({operatorId:'wienernetze',platform:'android'}).status!=='demo-only'||c.checkAvailability({operatorId:'unknown',platform:'android'}).status!=='unknown')return false;"
            + "let touched=0,rejected=0;for(const value of [{operatorId:'missing',platform:'android'},{operatorId:'wienernetze',platform:'android',apiAvailable:'true'},Object.defineProperty({},'apiAvailable',{get(){touched++;return true;}})]){"
            + "try{c.checkAvailability(value);}catch(error){if(error.code==='invalid-meter-selection')rejected++;}}if(touched!==0||rejected!==3)return false;"
            + "const wn=c.assess({operatorId:'wienernetze',modelId:'iskraemeco-am550',platform:'android'});"
            + "let invalid=false;try{c.assess({operatorId:'netz-noe',modelId:'iskraemeco-am550',platform:'android'});}catch(_){invalid=true;}"
            + "return invalid&&wn.routes.some(r=>r.action==='portal')&&Object.isFrozen(base.choices)&&Object.isFrozen(d.entries);"
            + "}catch(_){return false;}})()", false);
        require(unexpectedRequests.get() == 0 && catalogLoads.get() == 1, "webview-catalog-unexpected-io");
    }

    void verifyBlockedAssets() throws Exception {
        expectTrue("(() => {try {"
            + "const r={control:false,missing:false,query:false,directory:globalThis.EnergyOperatorDirectory};globalThis.__catalogSmoke=r;"
            + "for(const [path,key,allowed] of [['modules/meter-catalog.js','control',true],['modules/day-client.js','missing',false],['modules/operator-directory.js?x=1','query',false]]){"
            + "const s=document.createElement('script');s.onload=()=>{r[key]=allowed;};s.onerror=()=>{r[key]=!allowed;};s.src=path;document.head.append(s);}"
            + "return true;}catch(_){return false;}})()", false);
        expectTrue("(() => {const r=globalThis.__catalogSmoke;return !!r&&r.control===true&&r.missing===true&&r.query===true"
            + "&&r.directory===globalThis.EnergyOperatorDirectory&&typeof globalThis.EnergyDayClient==='undefined'"
            + "&&typeof globalThis.EnergyAndroidHost==='undefined';})()", true);
        require(!broken.get() && missingBlocked.get() && queryBlocked.get() && catalogLoads.get() == 2,
            "webview-policy-block-control-failed");
    }

    void verifyProviderBoundary() throws Exception {
        require(coreLoaded.equals(CORE_ASSETS), "webview-installed-core-not-loaded");
        // Browser-runtime adapters below are RAM-only synthetic callbacks, not a
        // transport or a change to the Android app's runtime/permission settings.
        // No app bootstrap, native bridge, browserAdapter or stored household is used.
        expectTrue("(() => {try {"
            + "const result={done:false,passed:false};globalThis.__providerBoundarySmoke=result;"
            + "(async()=>{'use strict';"
            + "if(typeof globalThis.EnergyAndroidHost!=='undefined')return false;"
            + "const R=globalThis.EnergySourceRegistry,S=globalThis.EnergyLocalStore,C=globalThis.EnergyLocalService,A=globalThis.EnergyDayAnalysis;"
            + "if(!R||!S||!C||!A)return false;"
            + "const sourceId='wienernetze.experimentalapi',meterId='AT'+'0'.repeat(31),now=Date.parse('2026-12-03T12:00:00Z'),date='2026-12-02';"
            + "const definition=R.providerDefinition(sourceId),meta=definition.providerMeta;"
            + "if(definition.kind!=='provider'||meta.operatorId!=='wienernetze'||meta.adapterContractVersion!==1||meta.providerApiVersion!==null||meta.testStatus!=='synthetic')return false;"
            + "if(!Object.isFrozen(definition)||!Object.isFrozen(meta)||!Object.isFrozen(meta.supportedRuntimes)||meta.supportedRuntimes.join('|')!=='browser')return false;"
            + "try{meta.operatorId='unreviewed';}catch(_){}try{meta.supportedRuntimes.push('android');}catch(_){}"
            + "if(R.providerDefinition(sourceId).providerMeta.operatorId!=='wienernetze'||meta.supportedRuntimes.join('|')!=='browser')return false;"
            + "const bounds=A.bounds(date),intervals=[];for(let start=bounds.start;start<bounds.end;start+=900000)intervals.push({start,end:start+900000,kwh:0.125,quality:'measured'});"
            + "const day={date,timeZone:'Europe/Vienna',...bounds,intervals,receivedIntervals:intervals.length,missingIntervals:0,complete:true};"
            + "const adapter={isAuthorized:async()=>true,listDates:async()=>[date],getDay:async()=>({meterId,day})};"
            + "for(const runtime of ['android','windows-private']){"
            + "let denied=false;try{R.create({[sourceId]:adapter},{runtime});}catch(error){denied=error.code==='invalid-adapter';}if(!denied)return false;"
            + "const memory=S.memoryAdapter();memory.write(JSON.stringify({...S.blank(),meterId,entries:[{sourceId,receivedAt:now,day}]}));"
            + "const store=S.create({adapter:memory,clock:()=>now}),registry=R.create({},{runtime}),service=C.create({store,registry,clock:()=>now}),state=service.load();"
            + "if(state.days.length!==1||state.meterId!==meterId||state.connection.canReadMeasurements!==false||registry.describe(sourceId).available!==false)return false;"
            + "if(JSON.parse(service.exportData()).entries[0].sourceId!==sourceId)return false;"
            + "service.clear();if(memory.read()!==null||service.snapshot().days.length!==0)return false;"
            + "}"
            + "async function race(regrant){"
            + "let granted=true,begin,release,calls=0;const entered=new Promise(resolve=>{begin=resolve;}),answer=new Promise(resolve=>{release=resolve;});"
            + "const memory=S.memoryAdapter(),store=S.create({adapter:memory,clock:()=>now});store.load();store.save({...S.blank(),meterId});"
            + "const registry=R.create({[sourceId]:{isAuthorized:async()=>granted,listDates:async()=>[date],getDay:async()=>{calls++;if(calls===1){begin();return answer;}return {meterId,day};}}},{runtime:'browser'});"
            + "const service=C.create({store,registry,clock:()=>now});service.load();const query={sourceId,meterId,date};"
            + "const pending=service.readSource(query).then(()=>false,error=>error.code===(regrant?'request-cancelled':'authorization-required'));"
            + "await entered;granted=false;if(regrant){service.invalidatePending();granted=true;}release({meterId,day});"
            + "if(await pending!==true||service.snapshot().days.length!==0||store.maintain().data.entries.length!==0||service.snapshot().meterId!==meterId||memory.read()!==null)return false;"
            + "if(!regrant){service.invalidatePending();granted=true;}const fresh=await service.readSource(query);"
            + "if(calls!==2||fresh.days.length!==1||fresh.meterId!==meterId||memory.read()!==null)return false;"
            + "service.clear();return service.snapshot().days.length===0&&service.snapshot().meterId===null&&memory.read()===null;"
            + "}"
            + "return await race(false)&&await race(true)&&typeof globalThis.EnergyAndroidHost==='undefined';"
            + "})().then(value=>{result.passed=value===true;result.done=true;},()=>{result.passed=false;result.done=true;});"
            + "return true;}catch(_){return false;}})()", false);
        expectTrue("(() => {const result=globalThis.__providerBoundarySmoke;return !!result&&result.done===true&&result.passed===true;})()", true);
    }

    String runtimeVersion() { return runtime; }

    private WebResourceResponse response(WebResourceRequest request) {
        if (closed.get()) return reply(403, "Forbidden", "text/plain", new byte[0]);
        try {
            String url = request.getUrl().toString();
            String path = (String) asset.invoke(null, url, request.getMethod());
            if (path == null) {
                if ((ORIGIN + DENIED).equals(url)) missingBlocked.set(true);
                else if ((ORIGIN + QUERY).equals(url)) queryBlocked.set(true);
                else unexpectedRequests.incrementAndGet();
                return reply(403, "Forbidden", "text/plain", new byte[0]);
            }
            if (request.isForMainFrame() && "day.html".equals(path))
                return reply(200, "OK", "text/html", DOCUMENT.getBytes(StandardCharsets.UTF_8));
            if (!request.isForMainFrame() && (DIRECTORY.equals(path) || CATALOG.equals(path) || CORE_ASSETS.contains(path))) {
                InputStream input = target.getAssets().open("www/" + path);
                if (DIRECTORY.equals(path)) directoryLoaded.set(true);
                else if (CATALOG.equals(path)) catalogLoads.incrementAndGet();
                else coreLoaded.add(path);
                return new WebResourceResponse("application/javascript", "UTF-8", 200, "OK", headers(), input);
            }
            // A narrower fixture policy never exposes extra production assets or a network fallback.
            unexpectedRequests.incrementAndGet();
            return reply(403, "Forbidden", "text/plain", new byte[0]);
        } catch (Exception failure) {
            broken.set(true);
            return reply(403, "Forbidden", "text/plain", new byte[0]);
        }
    }

    private void expectTrue(String script, boolean awaitReady) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicBoolean passed = new AtomicBoolean();
        AtomicBoolean finished = new AtomicBoolean();
        long deadline = SystemClock.uptimeMillis() + TIMEOUT_MS;
        Runnable poll = new Runnable() {
            @Override public void run() {
                if (finished.get()) return;
                if (closed.get() || broken.get() || web == null || SystemClock.uptimeMillis() >= deadline) { done.countDown(); return; }
                try {
                    web.evaluateJavascript(script, result -> {
                        if (finished.get()) return;
                        if ("true".equals(result)) { passed.set(true); done.countDown(); }
                        else if (awaitReady && "false".equals(result)) main.postDelayed(this, 40);
                        else done.countDown();
                    });
                } catch (RuntimeException failure) { done.countDown(); }
            }
        };
        require(main.post(poll), "webview-main-unavailable");
        boolean completed;
        try { completed = done.await(TIMEOUT_MS + 250, TimeUnit.MILLISECONDS); }
        finally { finished.set(true); main.removeCallbacks(poll); }
        require(completed && passed.get() && !broken.get(), "webview-boolean-check-failed");
    }

    private void onMain(Runnable action) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<Throwable> failure = new AtomicReference<>();
        Runnable work = () -> {
            try { action.run(); } catch (Throwable error) { failure.set(error); }
            finally { done.countDown(); }
        };
        require(main.post(work), "webview-main-unavailable");
        boolean completed;
        try { completed = done.await(TIMEOUT_MS, TimeUnit.MILLISECONDS); }
        finally { main.removeCallbacks(work); }
        require(completed && failure.get() == null, "webview-main-operation-failed");
    }

    @Override public void close() throws Exception {
        closed.set(true);
        onMain(() -> {
            if (web != null) {
                WebView previous = web;
                web = null;
                previous.stopLoading();
                previous.setWebChromeClient(null);
                previous.setWebViewClient(new WebViewClient());
                previous.destroy();
            }
        });
    }

    private static boolean publicVersion(String value) { return value != null && value.matches("[A-Za-z0-9._-]{1,120}"); }
    private static void require(boolean value, String code) { if (!value) throw new HouseholdV2Smoke.FixedFailure(code); }
    private static Map<String, String> headers() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Referrer-Policy", "no-referrer");
        return headers;
    }
    private static WebResourceResponse reply(int code, String reason, String mime, byte[] body) {
        return new WebResourceResponse(mime, "UTF-8", code, reason, headers(), new ByteArrayInputStream(body));
    }
}
