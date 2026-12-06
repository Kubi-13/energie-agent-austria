package at.energieagent.austria.smoke;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Fixed empty document, genuine JS-to-installed-bridge calls, boolean-only results. No Activity. */
final class HouseholdWebViewSmoke implements AutoCloseable {
    private static final long TIMEOUT_MS = 10000;
    private static final String URL = "https://appassets.androidplatform.net/day.html";
    private static final String DOCUMENT = "<!doctype html><html><head><meta charset=\"utf-8\">"
        + "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'\">"
        + "</head><body></body></html>";
    private final Context target;
    private final HouseholdV2Smoke fixture;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean closed = new AtomicBoolean();
    private final AtomicInteger requests = new AtomicInteger();
    private final AtomicInteger blockedFavicons = new AtomicInteger();
    private final AtomicInteger mainFrameRequests = new AtomicInteger();
    private final AtomicInteger nonGetRequests = new AtomicInteger();
    private final AtomicInteger foreignRequests = new AtomicInteger();
    private final AtomicInteger documentRequests = new AtomicInteger();
    private final AtomicInteger documentLoads = new AtomicInteger();
    private WebView web;
    private Object first, second;

    HouseholdWebViewSmoke(Context target, HouseholdV2Smoke fixture) { this.target = target; this.fixture = fixture; }

    void verify() throws Exception {
        first = fixture.newBridge();
        CountDownLatch ready = new CountDownLatch(1);
        onMain(() -> {
            WebView.setWebContentsDebuggingEnabled(false);
            web = new WebView(target); WebSettings settings = web.getSettings();
            settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(false); settings.setDatabaseEnabled(false);
            settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setBlockNetworkLoads(true);
            settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false); settings.setSupportMultipleWindows(false);
            settings.setGeolocationEnabled(false); settings.setSaveFormData(false); settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            web.setSaveEnabled(false); web.setSaveFromParentEnabled(false);
            CookieManager.getInstance().setAcceptCookie(false); CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
            web.setWebViewClient(new WebViewClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    String url = request.getUrl().toString();
                    // The fixture document has exactly one local GET mainframe route. No data: navigation.
                    if (URL.equals(url) && "GET".equals(request.getMethod()) && request.isForMainFrame()) {
                        documentLoads.incrementAndGet();
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK", null,
                            new ByteArrayInputStream(DOCUMENT.getBytes(StandardCharsets.UTF_8)));
                    }
                    // Chromium may request its default favicon. It is never loaded.
                    // Only this exact local GET subresource is expected; all other requests remain failures.
                    if ("https://appassets.androidplatform.net/favicon.ico".equals(url)
                            && "GET".equals(request.getMethod()) && !request.isForMainFrame()) {
                        blockedFavicons.incrementAndGet();
                    } else {
                        requests.incrementAndGet();
                        if (request.isForMainFrame()) mainFrameRequests.incrementAndGet();
                        if (!"GET".equals(request.getMethod())) nonGetRequests.incrementAndGet();
                        if (!url.startsWith("https://appassets.androidplatform.net/")) foreignRequests.incrementAndGet();
                        if (URL.equals(url)) documentRequests.incrementAndGet();
                    }
                    return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
                }
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }
                @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return true; }
                @Override public void onPageFinished(WebView view, String url) { if (URL.equals(url)) ready.countDown(); }
            });
            web.addJavascriptInterface(first, "HouseholdHost");
            web.loadUrl(URL);
        });
        HouseholdV2Smoke.check(ready.await(TIMEOUT_MS, TimeUnit.MILLISECONDS), "v2-js-document-timeout");
        expectTrue("v2-js-interface", "typeof HouseholdHost==='object'&&typeof HouseholdHost.read==='function'");
        expectTrue("v2-js-initial-read", "(()=>{try{const r=JSON.parse(HouseholdHost.read());return r.ok===true&&r.value===null&&typeof r.revision==='string';}catch(e){return false;}})()");
        expectTrue("v2-js-roundtrip-cas-delete", "(()=>{try{const h=globalThis.HouseholdHost,r=JSON.parse(h.read());"
            + "if(!r.ok||r.value!==null||typeof r.revision!=='string')return false;"
            + "const w=JSON.parse(h.write('synthetic-js-v2',r.revision));"
            + "if(!w.ok||w.revision===r.revision)return false;"
            + "if(JSON.parse(h.write('stale-js',r.revision)).ok||JSON.parse(h.remove(r.revision)).ok)return false;"
            + "const s=JSON.parse(h.read());if(!s.ok||s.value!=='synthetic-js-v2'||s.revision!==w.revision)return false;"
            + "const d=JSON.parse(h.remove(s.revision));if(!d.ok)return false;"
            + "const e=JSON.parse(h.read());return e.ok&&e.value===null&&e.revision===d.revision;"
            + "}catch(e){return false;}})()");
        // Keep the first Java object bound in the real WebView while a new owner revokes it.
        second = fixture.newBridge();
        expectTrue("v2-js-revoked-owner", "(()=>{try{const h=globalThis.HouseholdHost;return !JSON.parse(h.read()).ok"
            + "&&!JSON.parse(h.write('revived-js','invalid')).ok&&!JSON.parse(h.remove('invalid')).ok;}catch(e){return false;}})()");
        fixture.closeBridge(first);
        HouseholdV2Smoke.check(fixture.reply(second, "read").getBoolean("ok"), "v2-js-old-close-revoked-new");
        onMain(() -> {
            web.removeJavascriptInterface("HouseholdHost"); web.addJavascriptInterface(second, "HouseholdHost");
            web.loadUrl(URL);
        });
        // Interfaces become visible at the next page load; a bounded boolean poll observes that transition.
        long deadline = android.os.SystemClock.uptimeMillis() + TIMEOUT_MS;
        boolean rebound = false;
        while (android.os.SystemClock.uptimeMillis() < deadline) {
            if (evaluate("(()=>{try{return JSON.parse(HouseholdHost.read()).ok===true;}catch(e){return false;}})()")) { rebound = true; break; }
            Thread.sleep(25);
        }
        HouseholdV2Smoke.check(rebound, "v2-js-new-owner-not-bound");
        fixture.closeBridge(second);
        expectTrue("v2-js-closed-owner", "(()=>{try{return JSON.parse(HouseholdHost.read()).ok===false;}catch(e){return false;}})()");
        HouseholdV2Smoke.check(documentLoads.get() == 2, "v2-js-fixture-document-load-count");
        HouseholdV2Smoke.check(mainFrameRequests.get() == 0, "v2-js-unexpected-mainframe-request");
        HouseholdV2Smoke.check(nonGetRequests.get() == 0, "v2-js-unexpected-non-get-request");
        HouseholdV2Smoke.check(foreignRequests.get() == 0, "v2-js-unexpected-foreign-request");
        HouseholdV2Smoke.check(documentRequests.get() == 0, "v2-js-unexpected-document-request");
        HouseholdV2Smoke.check(requests.get() == 0, "v2-js-unexpected-local-subresource");
    }

    private void expectTrue(String code, String script) throws Exception { HouseholdV2Smoke.check(evaluate(script), code); }
    private boolean evaluate(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1); AtomicReference<String> result = new AtomicReference<>();
        onMain(() -> web.evaluateJavascript(script, value -> { result.set(value); done.countDown(); }));
        HouseholdV2Smoke.check(done.await(TIMEOUT_MS, TimeUnit.MILLISECONDS), "v2-js-callback-timeout");
        return "true".equals(result.get());
    }
    private void onMain(Runnable action) throws Exception {
        CountDownLatch done = new CountDownLatch(1); AtomicReference<Throwable> error = new AtomicReference<>();
        main.post(() -> { try { if (!closed.get()) action.run(); } catch (Throwable failure) { error.set(failure); } finally { done.countDown(); } });
        HouseholdV2Smoke.check(done.await(TIMEOUT_MS, TimeUnit.MILLISECONDS) && error.get() == null, "v2-webview-main-thread");
    }
    @Override public void close() throws Exception {
        if (closed.get()) return;
        // Revoke native capability before WebView teardown, including on an assertion failure.
        if (first != null) fixture.closeBridge(first);
        if (second != null) fixture.closeBridge(second);
        onMain(() -> {
            if (web != null) {
                web.stopLoading(); web.removeJavascriptInterface("HouseholdHost"); web.setWebViewClient(new WebViewClient());
                web.destroy(); web = null;
            }
            closed.set(true);
        });
    }
}
