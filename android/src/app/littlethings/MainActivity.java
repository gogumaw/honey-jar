package app.littlethings;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.*;
import java.io.*;
import java.util.*;

/** Shows the web app from files inside the APK. Nothing is loaded from, or sent to, the internet. */
public class MainActivity extends Activity {
  static final String HOST = "little-things.invalid", HOME = "https://" + HOST + "/index.html";
  private static final int SAVE = 1, PICK = 2;
  WebView web;
  private ValueCallback<Uri[]> picker;
  private String pending, pendingType;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (Build.VERSION.SDK_INT >= 33) try { // keep the contents out of the recent apps preview
      Activity.class.getMethod("setRecentsScreenshotEnabled", boolean.class).invoke(this, false);
    } catch (Exception ignored) { }
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true); // needed to read a backup file the user picks
    web.addJavascriptInterface(new Bridge(), "Native");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        return "blob".equals(r.getUrl().getScheme()) || "data".equals(r.getUrl().getScheme()) ? null : serve(r.getUrl());
      }
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; } // API 24+, so no @Override with the API 23 jar
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picker != null) picker.onReceiveValue(null);
        picker = cb;
        try {
          startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
          return true;
        } catch (RuntimeException e) { picker = null; return false; }
      }
    });
    setContentView(web);
    web.loadUrl(HOME);
  }

  WebResourceResponse serve(Uri u) {
    String path = u.getPath() == null ? "" : u.getPath().substring(1);
    try {
      if (!HOST.equals(u.getHost()) || path.contains("..")) throw new IOException("blocked");
      String type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2"
          : path.endsWith(".html") ? "text/html" : "application/json";
      return new WebResourceResponse(type, type.startsWith("image") || type.startsWith("font") ? null : "utf-8", getAssets().open(path));
    } catch (IOException e) {
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }
  }

  class Bridge {
    @JavascriptInterface public void save(final String name, final String type, final String text) {
      runOnUiThread(new Runnable() { public void run() {
        pending = text; pendingType = type;
        try {
          startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
        } catch (RuntimeException e) { saved(false); }
      } });
    }
  }
  private void saved(boolean ok) { pending = null; web.evaluateJavascript("window.onSaved && onSaved(" + ok + ")", null); }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
    if (code == PICK && picker != null) {
      picker.onReceiveValue(uri == null ? null : new Uri[] { uri });
      picker = null;
    } else if (code == SAVE) {
      boolean ok = false;
      if (uri != null && pending != null) try {
        OutputStream out = getContentResolver().openOutputStream(uri, "wt");
        try { out.write(pending.getBytes("UTF-8")); ok = true; } finally { out.close(); }
      } catch (Exception ignored) { }
      saved(ok);
      if (ok && "text/calendar".equals(pendingType)) try { // offer it to the calendar app straight away
        startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "text/calendar").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
      } catch (RuntimeException ignored) { }
    }
  }
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.onBack && onBack())", new ValueCallback<String>() {
      public void onReceiveValue(String handled) { if (!"true".equals(handled)) finish(); }
    });
  }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
