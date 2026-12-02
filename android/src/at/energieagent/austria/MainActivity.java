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
    private static final String BRIDGE_NAME = "EnergyAndroidHost";
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self'; "
        + "img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-src 'none'; "
        + "child-src 'none'; worker-src 'none'; media-src 'none'; manifest-src 'none'; "
        + "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private FrameLayout root;
    private WebView web;
    private NativeBridge bridge;

    @Override public void onCreate(Bundle ignoredState) {
        super.onCreate(null);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16, 21, 29));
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
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::finish);
        }
        try { openLocalApp(); }
        catch (RuntimeException error) { showUnavailable(); }
    }

    private void openLocalApp() {
        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 21, 29));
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
                    openPortal();
                    return true;
                }
                // Only the fixed app document may ever navigate this bridge-enabled view.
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
        bridge = new NativeBridge(AndroidStorage.open(getApplicationContext()));
        web.addJavascriptInterface(bridge, BRIDGE_NAME);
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

    private void openPortal() {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(ContentPolicy.PORTAL_URL));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException ignored) {
            Toast.makeText(this, R.string.portal_error, Toast.LENGTH_LONG).show();
        }
    }

    private WebResourceResponse bundled(String path) throws IOException {
        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css"
            : path.endsWith(".js") ? "application/javascript" : path.endsWith(".svg") ? "image/svg+xml" : "image/png";
        InputStream input = getAssets().open("www/" + path);
        return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers(), input);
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
        // Revocation is synchronous with every native write, before destroying the renderer.
        if (bridge != null) { bridge.close(); bridge = null; }
        if (web != null) {
            WebView old = web;
            web = null;
            old.removeJavascriptInterface(BRIDGE_NAME);
            old.stopLoading();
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

    @Override public void onBackPressed() { finish(); }
    @Override public void finish() { releaseWebView(); super.finish(); }
    @Override public void onDestroy() { releaseWebView(); super.onDestroy(); }
}
