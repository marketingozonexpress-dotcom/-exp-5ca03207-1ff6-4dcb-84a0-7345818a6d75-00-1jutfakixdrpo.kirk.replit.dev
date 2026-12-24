package ma.gslavallee.valleyschool;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedReader;
import java.io.InputStreamReader;

/**
 * Application Valley School : conteneur WebView de la plateforme web.
 * - écran de démarrage natif (logo), puis préchargeur animé de la plateforme
 * - envoi de photos / PDF (justificatifs, devoirs, activités)
 * - liens externes (WhatsApp, téléphone, e-mail, PDF) ouverts dans l'app adaptée
 * - page hors ligne avec possibilité de changer l'adresse du serveur
 */
public class MainActivity extends Activity {
    private static final int FILE_REQ = 42;
    private static final String OFFLINE = "file:///android_asset/offline.html";
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("vs", MODE_PRIVATE);
        Window w = getWindow();
        w.setStatusBarColor(0xFF00264A);

        web = new WebView(this);
        web.setBackgroundColor(0xFF00264A);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " ValleySchoolApp/1.0");
        web.addJavascriptInterface(new Bridge(), "VSApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }

            // API 24+ (appelée à l'exécution, absente du SDK 23 de compilation)
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return handleUrl(req.getUrl().toString());
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) view.loadUrl(OFFLINE);
            }

            @Override
            public void onReceivedError(WebView view, int code, String desc, String failingUrl) {
                if (failingUrl != null && failingUrl.equals(view.getUrl())) view.loadUrl(OFFLINE);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                String type = (types != null && types.length > 0 && types[0].length() > 0) ? types[0] : "*/*";
                if (type.contains(",")) {
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, type.split(","));
                } else {
                    i.setType(type);
                }
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "Choisir un fichier"), FILE_REQ);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        web.setDownloadListener(new android.webkit.DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String cd, String mime, long len) { openExternal(url); }
        });

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else if (serverUrl().isEmpty()) web.loadUrl(OFFLINE + "?setup=1");
        else web.loadUrl(serverUrl() + "/");
    }

    private String defaultUrl() {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(getAssets().open("server.txt")))) {
            String line = r.readLine();
            if (line != null && line.trim().startsWith("http")) return trim(line.trim());
        } catch (Exception ignored) { }
        return "";
    }

    private static String trim(String u) {
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        return u;
    }

    private String serverUrl() {
        return trim(prefs.getString("server", defaultUrl()));
    }

    private boolean handleUrl(String url) {
        Uri u = Uri.parse(url);
        String scheme = u.getScheme() == null ? "" : u.getScheme();
        if (scheme.equals("file")) return false;
        Uri server = Uri.parse(serverUrl());
        boolean sameHost = u.getHost() != null && u.getHost().equalsIgnoreCase(server.getHost());
        String path = u.getPath() == null ? "" : u.getPath().toLowerCase();
        if ((scheme.equals("https") || scheme.equals("http")) && sameHost && !path.endsWith(".pdf")) return false;
        openExternal(url);
        return true;
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException ignored) { }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_REQ && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    result = new Uri[n];
                    for (int k = 0; k < n; k++) result[k] = data.getClipData().getItemAt(k).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        String cur = web.getUrl();
        if (cur != null && cur.startsWith("file:")) { if (serverUrl().isEmpty()) finish(); else web.loadUrl(serverUrl() + "/"); return; }
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** Pont JavaScript : accessible via window.VSApp */
    private class Bridge {
        @JavascriptInterface
        public String getServer() { return serverUrl(); }

        @JavascriptInterface
        public String version() { return "1.0"; }

        @JavascriptInterface
        public void setServer(String url) {
            if (url == null) return;
            url = trim(url.trim());
            if (!url.startsWith("https://") && !url.startsWith("http://")) url = "https://" + url;
            prefs.edit().putString("server", url).apply();
            reload();
        }

        @JavascriptInterface
        public void resetServer() {
            prefs.edit().remove("server").apply();
            reload();
        }

        @JavascriptInterface
        public void reload() {
            runOnUiThread(new Runnable() { public void run() { web.loadUrl(serverUrl().isEmpty() ? OFFLINE + "?setup=1" : serverUrl() + "/"); } });
        }
    }
}
