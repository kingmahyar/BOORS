package ir.bourseyar.app;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;

/** گزارش ساده برای عیب‌یابی: در فایل run.log می‌نویسد و روی صفحهٔ شروع نشان داده می‌شود. */
final class Diag {
    private static File dir;
    static synchronized void init(Context c) {
        if (dir != null) return;
        dir = c.getFilesDir();
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override public void uncaughtException(Thread t, Throwable e) {
                StringWriter w = new StringWriter(); e.printStackTrace(new PrintWriter(w));
                log("CRASH in " + t.getName() + ": " + w);
                if (prev != null) prev.uncaughtException(t, e);
            }
        });
    }
    static synchronized void log(String m) {
        if (dir == null) return;
        try (FileOutputStream o = new FileOutputStream(new File(dir, "run.log"), true)) {
            o.write((new java.text.SimpleDateFormat("HH:mm:ss").format(new java.util.Date()) + " " + m + "\n").getBytes("UTF-8"));
        } catch (Exception ignored) { }
    }
    static String tail(String name, int lines) {
        if (dir == null) return "";
        try {
            File f = new File(dir, name); if (!f.exists()) return "";
            byte[] b = new byte[(int) Math.min(f.length(), 20000)];
            try (java.io.RandomAccessFile r = new java.io.RandomAccessFile(f, "r")) { r.seek(Math.max(0, f.length() - b.length)); r.readFully(b); }
            String[] p = new String(b, "UTF-8").split("\n"); StringBuilder sb = new StringBuilder();
            for (int i = Math.max(0, p.length - lines); i < p.length; i++) sb.append(p[i]).append('\n');
            return sb.toString();
        } catch (Exception e) { return ""; }
    }
}
