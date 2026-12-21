package io.github.vectormj.game;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetManager;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;

// The whole site ships inside the app. Lan serves it to this screen and to the phones nearby.
public class MainActivity extends Activity {
  static Lan lan; // one for the whole app

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    if (lan == null) {
      AssetManager assets = getAssets();
      lan = new Lan(path -> { try { return assets.open("site/" + path); } catch (IOException e) { return null; } });
      try { lan.start(); } catch (IOException e) { throw new RuntimeException(e); }
    }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); // a phone that sleeps drops out of the table
    WebView web = new WebView(this);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.setWebChromeClient(new WebChromeClient()); // shows prompt(), where the invite link can be copied
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if ("127.0.0.1".equals(request.getUrl().getHost())) return false;
        startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); // other links open in the browser
        return true;
      }
    });
    web.loadUrl("http://127.0.0.1:" + Lan.PORT + "/");
    setContentView(web);
  }

  @Override public void onBackPressed() { moveTaskToBack(true); } // keeps the game going
}
