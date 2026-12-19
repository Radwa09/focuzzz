package app.focuzzz.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.provider.Settings;
import android.util.Log;

/**
 * Sideload-friendly foreground app blocker using Usage Access (PACKAGE_USAGE_STATS)
 * + Display Over Other Apps (SYSTEM_ALERT_WINDOW). Works on Android 13-15 without
 * triggering the Accessibility "Controlled by restricted setting" block.
 *
 * Runs ONLY while a focus session with Strict Focus Lock is active, and stops itself
 * immediately when the session ends. Never blocks Focuzzz, WebView/YouTube, System UI,
 * keyboards/IMEs, phone calls, or the home launcher.
 */
public class FocusUsageWatcherService extends Service {
    private static final String TAG = "FocuzzzUsageWatcher";
    private static final String CHANNEL_ID = "focuzzz-focus-lock";
    private static final int NOTIF_ID = 1009;
    private static final long POLL_INTERVAL_MS = 800L;

    private HandlerThread workerThread;
    private Handler workerHandler;
    private String lastBlockedPackage = null;
    private long lastBlockAtMs = 0L;
    private String cachedLauncherPackage = null;

    private final Runnable pollTask = new Runnable() {
        @Override
        public void run() {
            try {
                if (!FocusBlockerStore.isSessionActive(FocusUsageWatcherService.this)) {
                    stopSelf();
                    return;
                }
                checkForegroundApp();
            } catch (Exception e) {
                Log.w(TAG, "poll error", e);
            }
            if (workerHandler != null) {
                workerHandler.postDelayed(this, POLL_INTERVAL_MS);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        workerThread = new HandlerThread("FocuzzzUsageWatcherThread");
        workerThread.start();
        workerHandler = new Handler(workerThread.getLooper());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!FocusBlockerStore.isSessionActive(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        startAsForeground();
        if (workerHandler != null) {
            workerHandler.removeCallbacks(pollTask);
            workerHandler.post(pollTask);
        }
        return START_STICKY;
    }

    private void startAsForeground() {
        boolean isAr = "ar".equals(FocusBlockerStore.getLang(this));
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                isAr ? "قفل التركيز الصارم" : "Focuzzz Focus Lock",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription(isAr ? "يحظر التطبيقات المشتتة أثناء جلسة التركيز فقط" : "Blocks distracting apps only during active focus sessions");
            ch.setSound(null, null);
            manager.createNotificationChannel(ch);
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        Bitmap largeIcon = BitmapFactory.decodeResource(getResources(), R.drawable.ic_notif_cat);
        builder
            .setSmallIcon(R.drawable.ic_stat_focuzzz)
            .setColor(Color.parseColor("#7C3AED"))
            .setContentTitle(isAr ? "قفل التركيز نشط 🐾" : "Focus Lock Active 🐾")
            .setContentText(isAr ? "التطبيقات المشتتة محظورة أثناء الجلسة" : "Distracting apps are blocked during your session")
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true);
        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon);
        }

        Notification notif = builder.build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, notif);
        }
    }

    private void checkForegroundApp() {
        // Authoritative foreground guard: if Focuzzz MainActivity is resumed, NEVER block
        // (keeps embedded YouTube lesson videos, WebView, and dialogs 100% uninterrupted).
        if (FocusBlockerStore.isAppInForeground(this)) {
            lastBlockedPackage = null;
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            return;
        }

        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return;

        long now = System.currentTimeMillis();
        UsageEvents events = usm.queryEvents(now - 6000L, now);
        if (events == null) return;

        UsageEvents.Event ev = new UsageEvents.Event();
        String latestPkg = null;
        long latestTs = 0L;
        while (events.hasNextEvent()) {
            events.getNextEvent(ev);
            int type = ev.getEventType();
            if (type == UsageEvents.Event.ACTIVITY_RESUMED || type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                if (ev.getTimeStamp() >= latestTs && ev.getPackageName() != null) {
                    latestTs = ev.getTimeStamp();
                    latestPkg = ev.getPackageName();
                }
            }
        }

        if (latestPkg == null || latestPkg.isEmpty()) return;
        if (latestPkg.equals(getPackageName()) || latestPkg.equals(launcherPackage())) {
            lastBlockedPackage = null;
            return;
        }
        if (!FocusBlockerStore.isBlocked(this, latestPkg)) {
            lastBlockedPackage = null;
            return;
        }

        if (latestPkg.equals(lastBlockedPackage) && now - lastBlockAtMs < 1500L) return;
        lastBlockedPackage = latestPkg;
        lastBlockAtMs = now;

        Intent blockIntent = new Intent(this, BlockActivity.class);
        blockIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        blockIntent.putExtra(BlockActivity.EXTRA_BLOCKED_PACKAGE, latestPkg);
        startActivity(blockIntent);
    }

    private String launcherPackage() {
        if (cachedLauncherPackage != null) return cachedLauncherPackage;
        try {
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            android.content.pm.ResolveInfo info = getPackageManager()
                .resolveActivity(home, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
            cachedLauncherPackage = info != null && info.activityInfo != null
                ? info.activityInfo.packageName : "";
        } catch (Exception e) {
            cachedLauncherPackage = "";
        }
        return cachedLauncherPackage;
    }

    @Override
    public void onDestroy() {
        if (workerHandler != null) {
            workerHandler.removeCallbacks(pollTask);
            workerHandler = null;
        }
        if (workerThread != null) {
            workerThread.quitSafely();
            workerThread = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
