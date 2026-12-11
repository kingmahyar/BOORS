package ir.bourseyar.app;

import android.content.Context;
import android.content.res.AssetManager;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** کپی کد برنامه از assets به حافظه داخلی و راه‌اندازی Node. */
final class Boot {
    static final int PORT = 8765;
    static final String BASE = "http://127.0.0.1:" + PORT;

    static void ensureStarted(Context ctx) {
        Diag.init(ctx); Diag.log("service: preparing files");
        File app = new File(ctx.getFilesDir(), "app");
        File mark = new File(ctx.getFilesDir(), "app.version");
        String ver = String.valueOf(version(ctx));
        try {
            if (!mark.exists() || !ver.equals(read(mark))) {
                for (String n : new String[]{"lib", "public", "server.js", "android-main.mjs", "package.json"}) deleteTree(new File(app, n));
                copyAssets(ctx.getAssets(), "nodejs", app);
                write(mark, ver);
            }
        } catch (Exception e) { throw new RuntimeException("کپی فایل‌های برنامه ناموفق بود: " + e, e); }

        File data = new File(ctx.getFilesDir(), "data"); data.mkdirs();
        File ext = ctx.getExternalFilesDir("backups");
        File bk = ext != null ? ext : new File(ctx.getFilesDir(), "backups"); bk.mkdirs();
        Diag.log("files ready: " + new File(app, "server.js").exists() + " / " + new File(app, "android-main.mjs").exists());
        NodeBridge.setEnv("BY_ANDROID", "1");
        NodeBridge.setEnv("BY_DATA", data.getAbsolutePath());
        NodeBridge.setEnv("BY_BACKUPS", bk.getAbsolutePath());
        NodeBridge.setEnv("PORT", String.valueOf(PORT));
        NodeBridge.setEnv("BY_HOST", "127.0.0.1");
        NodeBridge.setEnv("HOME", ctx.getFilesDir().getAbsolutePath());
        NodeBridge.setEnv("TMPDIR", ctx.getCacheDir().getAbsolutePath());
        Diag.log("starting node");
        NodeBridge.startOnce(new String[]{"node", new File(app, "android-main.mjs").getAbsolutePath()});
        Diag.log("node thread launched");
    }

    private static long version(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).lastUpdateTime; } catch (Exception e) { return 0; }
    }
    private static void copyAssets(AssetManager am, String from, File to) throws Exception {
        String[] kids = am.list(from);
        if (kids != null && kids.length > 0) {
            to.mkdirs();
            for (String k : kids) copyAssets(am, from + "/" + k, new File(to, k));
        } else {
            File parent = to.getParentFile(); if (parent != null) parent.mkdirs();
            try (InputStream in = am.open(from); OutputStream out = new FileOutputStream(to)) {
                byte[] b = new byte[16384]; int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
            }
        }
    }
    private static void deleteTree(File f) {
        if (!f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File c : k) deleteTree(c);
        f.delete();
    }
    private static String read(File f) throws Exception {
        try (InputStream in = new java.io.FileInputStream(f)) { byte[] b = new byte[(int) f.length()]; int n = in.read(b); return new String(b, 0, Math.max(n, 0), "UTF-8"); }
    }
    private static void write(File f, String s) throws Exception {
        try (OutputStream o = new FileOutputStream(f)) { o.write(s.getBytes("UTF-8")); }
    }
}
