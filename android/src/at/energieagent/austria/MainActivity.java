package at.energieagent.austria;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ClientCertRequest;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.HttpAuthHandler;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebBackForwardList;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Offline-only app shell. The browser portal is a separate app, never a bridge document. */
public final class MainActivity extends Activity {
    private static final String CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; "
        + "img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src 'none'; "
        + "child-src 'none'; worker-src 'self'; media-src 'none'; manifest-src 'none'; "
        + "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private FrameLayout root;
    private WebView web;
    private InvoiceImagesBridge invoiceImages;
    private InvoiceSetupBridge invoiceSetup;
    private BackupFilesBridge backupFiles;
    private HouseholdBridge household;
    private MeterDocumentsBridge meterDocuments;
    private WienerNetzeBridge wienerNetze;
    private NetzNoeExampleBridge noeExample;
    private HistoryBackupBridge historyBackup;
    private HistoryBackupBridge noeHistoryBackup;
    private boolean checkingBack;

    @Override public void onCreate(Bundle ignoredState) {
        super.onCreate(null);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(17, 16, 25));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                return WindowInsets.CONSUMED;
            }
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        root.requestApplyInsets();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::backFromDemo);
        }
        // Opening the welcome page does not read or reconcile any example profile.
        // The selected profile reconciles its own prior opt-in when explicitly opened.
        try { openLocalApp(); }
        catch (RuntimeException error) { showUnavailable(); }
    }

    private void openLocalApp() {
        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(17, 16, 25));
        web.setSaveEnabled(false);
        web.setSaveFromParentEnabled(false);
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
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
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        settings.setSafeBrowsingEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        applyTextSize();
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(false);
        cookies.setAcceptThirdPartyCookies(web, false);
        cookies.removeAllCookies(null);
        web.clearCache(true);
        ServiceWorkerController workers = ServiceWorkerController.getInstance();
        workers.getServiceWorkerWebSettings().setAllowFileAccess(false);
        workers.getServiceWorkerWebSettings().setAllowContentAccess(false);
        workers.getServiceWorkerWebSettings().setBlockNetworkLoads(true);
        workers.setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) { return blocked(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, false, false);
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                callback.onReceiveValue(null);
                return true;
            }
            @Override public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, android.os.Message message) {
                return false;
            }
        });
        web.setDownloadListener((url, agent, disposition, type, length) -> { /* No download capability. */ });
        // Distinct new capabilities; the legacy household bridge remains unbound.
        invoiceImages = new InvoiceImagesBridge(this, web);
        invoiceSetup = new InvoiceSetupBridge(InvoiceStorage.open(this));
        web.addJavascriptInterface(invoiceImages, "InvoiceHost");
        web.addJavascriptInterface(invoiceSetup, "InvoiceSetupHost");
        backupFiles = new BackupFilesBridge(this, web);
        web.addJavascriptInterface(backupFiles, "BackupHost");
        household = new HouseholdBridge(HouseholdStorage.open(this));
        web.addJavascriptInterface(household, "HouseholdHost");
        meterDocuments = new MeterDocumentsBridge(this, web);
        web.addJavascriptInterface(meterDocuments, "MeterDocumentsHost");
        // Only a volatile example connector is bound. No token, key, URL or live transport input.
        wienerNetze = new WienerNetzeBridge(new WienerNetzeSession(WienerNetzeAccessStorage.open(this), ExampleHistoryController.open(this)));
        web.addJavascriptInterface(wienerNetze, "WienerNetzeHost");
        noeExample = new NetzNoeExampleBridge(new NetzNoeExampleSession(ExampleHistoryController.open(this, ExampleScenario.NETZ_NOE)));
        web.addJavascriptInterface(noeExample, "NoeExampleHost");
        historyBackup = new HistoryBackupBridge(ExampleHistoryController.open(this));
        web.addJavascriptInterface(historyBackup, "HistoryBackupHost");
        noeHistoryBackup = new HistoryBackupBridge(ExampleHistoryController.open(this, ExampleScenario.NETZ_NOE));
        web.addJavascriptInterface(noeHistoryBackup, "NetzNoeHistoryBackupHost");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                String path = ContentPolicy.asset(url, request.getMethod());
                if (path == null || request.isForMainFrame() != "day.html".equals(path)) return blocked();
                try { return bundled(path); }
                catch (IOException ignored) { return blocked(); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (ContentPolicy.externalPortal(url, request.isForMainFrame(), request.hasGesture(), request.getMethod())) {
                    openPortal(url);
                    return true;
                }
                // Only the fixed app document may navigate this offline WebView.
                return !request.isForMainFrame() || !"GET".equals(request.getMethod()) || !ContentPolicy.START_URL.equals(url);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return true; }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) { handler.cancel(); }
            @Override public void onReceivedHttpAuthRequest(WebView view, HttpAuthHandler handler, String host, String realm) { handler.cancel(); }
            @Override public void onReceivedClientCertRequest(WebView view, ClientCertRequest request) { request.cancel(); }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                showUnavailable();
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(ContentPolicy.START_URL);
    }

    private void applyTextSize() {
        if (web != null) {
            // Respect the actual system font setting; do not silently cap large accessibility text.
            float scale = getResources().getConfiguration().fontScale;
            int percent = Float.isNaN(scale) || scale <= 0 ? 100 : Math.max(1, Math.round(scale * 100));
            web.getSettings().setTextZoom(percent);
        }
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        applyTextSize();
        if (root != null) root.requestApplyInsets();
    }

    @Override public void onNewIntent(Intent ignoredIntent) {
        super.onNewIntent(ignoredIntent);
        // Launcher intents cannot navigate, supply source URLs, or alter the selected household.
    }

    private void openPortal(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException ignored) {
            Toast.makeText(this, R.string.portal_error, Toast.LENGTH_LONG).show();
        }
    }

    private WebResourceResponse bundled(String path) throws IOException {
        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css"
            : path.endsWith(".wasm") ? "application/wasm" : path.endsWith(".traineddata") ? "application/octet-stream"
            : path.endsWith(".gz") ? "application/octet-stream" : path.endsWith(".json") ? "application/json"
            : path.endsWith(".txt") ? "text/plain" : path.endsWith(".js") ? "application/javascript" : path.endsWith(".svg") ? "image/svg+xml" : "image/png";
        InputStream input = getAssets().open("www/" + path);
        Map<String, String> responseHeaders = headers();
        if ("modules/invoice-worker.js".equals(path)) {
            responseHeaders.put("Content-Security-Policy", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
                + "connect-src 'self'; worker-src 'none'; object-src 'none'");
        }
        return new WebResourceResponse(mime, (mime.equals("image/png") || mime.equals("application/octet-stream") || mime.equals("application/wasm")) ? null : "UTF-8", 200, "OK", responseHeaders, input);
    }

    private static Map<String, String> headers() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Referrer-Policy", "no-referrer");
        return headers;
    }

    private static WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", headers(), new ByteArrayInputStream(new byte[0]));
    }

    private void releaseWebView() {
        checkingBack = false;
        if (noeHistoryBackup != null) { noeHistoryBackup.close(); noeHistoryBackup = null; }
        if (noeExample != null) { noeExample.close(); noeExample = null; }
        if (historyBackup != null) { historyBackup.close(); historyBackup = null; }
        if (wienerNetze != null) { wienerNetze.close(); wienerNetze = null; }
        if (household != null) { household.close(); household = null; }
        if (meterDocuments != null) { meterDocuments.close(); meterDocuments = null; }
        if (backupFiles != null) { backupFiles.close(); backupFiles = null; }
        if (invoiceImages != null) { invoiceImages.close(); invoiceImages = null; }
        if (invoiceSetup != null) { invoiceSetup.close(); invoiceSetup = null; }
        if (web != null) {
            WebView old = web;
            web = null;
            old.stopLoading();
            old.removeJavascriptInterface("InvoiceHost");
            old.removeJavascriptInterface("InvoiceSetupHost");
            old.removeJavascriptInterface("BackupHost");
            old.removeJavascriptInterface("HouseholdHost");
            old.removeJavascriptInterface("MeterDocumentsHost");
            old.removeJavascriptInterface("WienerNetzeHost");
            old.removeJavascriptInterface("HistoryBackupHost");
            old.removeJavascriptInterface("NoeExampleHost");
            old.removeJavascriptInterface("NetzNoeHistoryBackupHost");
            old.setWebChromeClient(null);
            old.setWebViewClient(new WebViewClient());
            if (root != null) root.removeView(old);
            old.clearHistory();
            old.destroy();
        }
    }

    private void showUnavailable() {
        releaseWebView();
        if (root == null) return;
        root.removeAllViews();
        TextView message = new TextView(this);
        message.setText(R.string.webview_error);
        message.setTextColor(Color.WHITE);
        message.setTextSize(20);
        int padding = Math.round(24 * getResources().getDisplayMetrics().density);
        message.setPadding(padding, padding, padding, padding);
        root.addView(message);
    }

    private void backFromDemo() {
        if (checkingBack) return;
        WebView currentWeb = web;
        if (currentWeb == null || !ContentPolicy.START_URL.equals(currentWeb.getUrl())) {
            finish();
            return;
        }
        if (currentWeb.canGoBack()) {
            WebBackForwardList history = currentWeb.copyBackForwardList();
            int current = history.getCurrentIndex();
            if (current > 0 && ContentPolicy.START_URL.equals(history.getItemAtIndex(current).getUrl())
                    && ContentPolicy.START_URL.equals(history.getItemAtIndex(current - 1).getUrl())) {
                currentWeb.goBack();
                return;
            }
        }
        checkingBack = true;
        // The local view can cancel Back while editing, restoring or confirming a change.
        try {
            currentWeb.evaluateJavascript("!window.dispatchEvent(new Event('eaa-android-back', {cancelable: true}))", handled -> {
                if (web != currentWeb) return;
                checkingBack = false;
                if ("false".equals(handled)) finish();
            });
        } catch (RuntimeException unavailable) {
            // A failed check is not permission to discard the screen and its inputs.
            checkingBack = false;
        }
    }

    @Override public void onBackPressed() { backFromDemo(); }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (backupFiles != null && backupFiles.activityResult(requestCode, resultCode, data)) return;
        if (meterDocuments != null && meterDocuments.activityResult(requestCode, resultCode, data)) return;
        if (invoiceImages != null) invoiceImages.activityResult(requestCode, resultCode, data);
    }
    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (invoiceImages != null) invoiceImages.permissionResult(requestCode, results);
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("if(document.visibilityState==='visible')document.dispatchEvent(new Event('visibilitychange'));", null);
    }
    @Override protected void onPause() { if (meterDocuments != null) meterDocuments.pause(); if (backupFiles != null) backupFiles.pause(); if (invoiceImages != null) invoiceImages.pause(); super.onPause(); }
    @Override public void finish() { releaseWebView(); super.finish(); }
    @Override public void onDestroy() { releaseWebView(); super.onDestroy(); }
}
