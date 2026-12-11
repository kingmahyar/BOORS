package ir.bourseyar.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** سرویس پیش‌زمینه: Node را روشن نگه می‌دارد و اعلان‌های صف سرور را روی گوشی نشان می‌دهد. */
public class NodeService extends Service {
    static final String CH_RUN = "run", CH_ALERT = "alerts";
    private Thread poller;
    private volatile boolean alive = true;
    private PowerManager.WakeLock wake;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        channels();
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH_RUN) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat).setContentTitle("بورس‌یار در حال پایش است").setContentText("برای باز کردن برنامه بزنید").setContentIntent(pi).setOngoing(true);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_MIN);
        Notification n = b.build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(1, n);

        if (wake == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "bourse:node");
            wake.setReferenceCounted(false); wake.acquire();
        }
        try { Boot.ensureStarted(this); } catch (Throwable t) { android.util.Log.e("BOURSE", "start failed", t); Diag.log("service start failed: " + t); }
        if (poller == null) {
            poller = new Thread(new Runnable() { @Override public void run() { pollLoop(); } }, "outbox");
            poller.setDaemon(true); poller.start();
        }
        return START_STICKY;
    }

    @Override public void onDestroy() { alive = false; if (wake != null && wake.isHeld()) wake.release(); super.onDestroy(); }

    private void channels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CH_RUN, "وضعیت پایش", NotificationManager.IMPORTANCE_MIN));
        NotificationChannel a = new NotificationChannel(CH_ALERT, "هشدارهای بازار", NotificationManager.IMPORTANCE_HIGH);
        a.enableVibration(true);
        nm.createNotificationChannel(a);
    }

    private void pollLoop() {
        SharedPreferences sp = getSharedPreferences("by", MODE_PRIVATE);
        while (alive) {
            try {
                long after = sp.getLong("after", 0);
                JSONObject r = getJson(Boot.BASE + "/api/outbox?after=" + after);
                if (r != null) {
                    long max = r.optLong("max", 0);
                    if (after > max) { sp.edit().putLong("after", max).apply(); }   // داده سرور بازنشانی شده
                    JSONArray items = r.optJSONArray("items");
                    long last = after;
                    for (int i = 0; items != null && i < items.length(); i++) {
                        JSONObject o = items.getJSONObject(i);
                        show(o); last = Math.max(last, o.optLong("seq", 0));
                    }
                    if (last > after) sp.edit().putLong("after", last).apply();
                }
            } catch (Throwable ignored) { }
            try { Thread.sleep(15000); } catch (InterruptedException e) { return; }
        }
    }

    private void show(JSONObject o) {
        String page = o.optString("page", "portfolio");
        Intent open = new Intent(this, MainActivity.class).putExtra("page", page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int id = o.optInt("id", 0);
        PendingIntent pi = PendingIntent.getActivity(this, id, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        boolean high = o.optBoolean("high", true);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH_ALERT) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat).setContentTitle(o.optString("title")).setContentText(o.optString("text"))
         .setStyle(new Notification.BigTextStyle().bigText(o.optString("text"))).setContentIntent(pi).setAutoCancel(true);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(high ? Notification.PRIORITY_HIGH : Notification.PRIORITY_DEFAULT);
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(2000 + id, b.build());
    }

    static JSONObject getJson(String u) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
            c.setConnectTimeout(3000); c.setReadTimeout(5000);
            if (c.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
            return new JSONObject(sb.toString());
        } catch (Exception e) { return null; }
    }
}
