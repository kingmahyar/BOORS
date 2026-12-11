package ir.bourseyar.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** بعد از روشن شدن گوشی (یا به‌روزرسانی برنامه) سرویس پایش را دوباره بالا می‌آورد. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        try {
            Intent s = new Intent(c, NodeService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s);
        } catch (Throwable ignored) { /* بعضی گوشی‌ها شروع خودکار را محدود می‌کنند؛ با باز کردن برنامه دوباره روشن می‌شود */ }
    }
}
