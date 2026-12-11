package ir.bourseyar.app;

/** پل به Node.js که داخل همین فرایند اجرا می‌شود (کتابخانه libnode.so). */
final class NodeBridge {
    static { System.loadLibrary("node"); System.loadLibrary("bourse-native"); }
    private static boolean started = false;

    static native void setEnv(String key, String value);
    static native int start(String[] args);

    /** فقط یک بار در عمر فرایند؛ Node نمی‌تواند در همان فرایند دوباره شروع شود. */
    static synchronized void startOnce(final String[] args) {
        if (started) return;
        started = true;
        Thread t = new Thread(null, new Runnable() {
            @Override public void run() { try { int c = start(args); Diag.log("node returned " + c); } catch (Throwable t) { Diag.log("node start error: " + t); } started = false; }
        }, "node-main", 4 * 1024 * 1024);
        t.start();
    }
}
