package ir.bourseyar.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
    private static final int REQ_FILE = 11, REQ_SAVE = 12, REQ_NOTIF = 13;
    private WebView web;
    private TextView splash;
    private ValueCallback<Uri[]> chooser;
    private String pendingUrl, pendingName;
    private volatile boolean loaded = false;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Diag.init(this); Diag.log("---- launch ----");
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#EEF3FF"));
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        splash = new TextView(this);
        splash.setText("بورس‌یار\n\nدر حال راه‌اندازی…\n\nبا تقدیم عشق به همسر عزیزم\nSomayeh \u2665");splash.setPadding(24, 48, 24, 24);
        splash.setGravity(Gravity.TOP | Gravity.CENTER_HORIZONTAL); splash.setTextSize(17); splash.setTextColor(Color.parseColor("#1C2740"));
        splash.setBackgroundColor(Color.parseColor("#EEF3FF"));
        root.addView(splash, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT); s.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) {
                Uri u = r.getUrl(); String h = u.getHost() == null ? "" : u.getHost();
                if (h.equals("127.0.0.1") || h.equals("localhost")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) { splash.setVisibility(View.GONE); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                try { startActivityForResult(p.createIntent(), REQ_FILE); } catch (Exception e) { chooser = null; return false; }
                return true;
            }
        });
        web.setDownloadListener(new DownloadListener() {
            @Override public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                pendingUrl = url; pendingName = URLUtil.guessFileName(url, cd, mime);
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime).putExtra(Intent.EXTRA_TITLE, pendingName);
                startActivityForResult(i, REQ_SAVE);
            }
        });

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        startNode();
        askBattery();
        waitAndLoad(getIntent());
    }

    private void startNode() {
        Intent s = new Intent(this, NodeService.class);
        try { if (Build.VERSION.SDK_INT >= 26) startForegroundService(s); else startService(s); }
        catch (Throwable t) { Toast.makeText(this, "راه‌اندازی سرویس ناموفق بود: " + t.getMessage(), Toast.LENGTH_LONG).show(); }
    }

    /** یک بار از کاربر می‌خواهد برنامه از بهینه‌سازی باتری مستثنا شود تا پایش پس‌زمینه قطع نشود. */
    private void askBattery() {
        SharedPreferences sp = getSharedPreferences("by", MODE_PRIVATE);
        if (sp.getBoolean("batAsked", false)) return;
        sp.edit().putBoolean("batAsked", true).apply();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (!pm.isIgnoringBatteryOptimizations(getPackageName()))
                startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Throwable ignored) { }
    }

    private void waitAndLoad(final Intent it) {
        final String page = it != null && it.getStringExtra("page") != null ? it.getStringExtra("page") : "home";
        new Thread(new Runnable() {
            @Override public void run() {
                for (int i = 0; i < 90; i++) {
                    final int sec = i;
                    runOnUiThread(new Runnable() { @Override public void run() { if (!loaded) splash.setText("بورس‌یار\n\nدر حال راه‌اندازی…\n\nبا تقدیم عشق به همسر عزیزم\nSomayeh \u2665" + (sec >= 10 ? "\n\n" + Diag.tail("run.log", 14) + "\n" + Diag.tail("node.log", 10) : "")); } });
                    if (NodeService.getJson(Boot.BASE + "/api/status") != null) {
                        runOnUiThread(new Runnable() { @Override public void run() { loaded = true; web.loadUrl(Boot.BASE + "/#/" + page); } });
                        return;
                    }
                    try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
                }
                runOnUiThread(new Runnable() { @Override public void run() {
                    splash.setText("موتور برنامه بالا نیامد. از این صفحه عکس بگیرید و بفرستید.\n\n" + Diag.tail("run.log", 20) + "\n" + Diag.tail("node.log", 14));
                } });
            }
        }, "wait-node").start();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); setIntent(i);
        String p = i.getStringExtra("page");
        if (p != null && loaded) web.loadUrl(Boot.BASE + "/#/" + p);
    }

    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_FILE && chooser != null) {
            chooser.onReceiveValue(res == RESULT_OK && data != null ? WebChromeClient.FileChooserParams.parseResult(res, data) : null);
            chooser = null;
        } else if (req == REQ_SAVE && res == RESULT_OK && data != null && data.getData() != null && pendingUrl != null) {
            final Uri to = data.getData(); final String url = pendingUrl;
            new Thread(new Runnable() { @Override public void run() {
                String msg;
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    try (InputStream in = c.getInputStream(); OutputStream out = getContentResolver().openOutputStream(to)) {
                        byte[] b = new byte[16384]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n);
                    }
                    msg = "ذخیره شد";
                } catch (Exception e) { msg = "ذخیره ناموفق بود: " + e.getMessage(); }
                final String m = msg;
                runOnUiThread(new Runnable() { @Override public void run() { Toast.makeText(MainActivity.this, m, Toast.LENGTH_LONG).show(); } });
            } }).start();
        }
    }
}
