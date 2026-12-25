package app.focuzzz.mobile;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.app.AppOpsManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.text.TextUtils;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONException;

/**
 * Bridge between the web UI and the native app blocker.
 * The user picks which apps to block; blocking only happens while a
 * focus session is active and the accessibility service is enabled.
 */
@CapacitorPlugin(name = "FocusBlocker")
public class FocusBlockerPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context context = getContext();
        boolean usageOk = isUsageAccessEnabled(context);
        boolean overlayOk = isOverlayEnabled(context);
        boolean a11yOk = isAccessibilityEnabled(context);
        JSObject result = new JSObject();
        result.put("usageAccessEnabled", usageOk);
        result.put("overlayEnabled", overlayOk);
        result.put("accessibilityEnabled", a11yOk);
        result.put("blockerReady", (usageOk && overlayOk) || a11yOk);
        result.put("sessionActive", FocusBlockerStore.isSessionActive(context));
        result.put("blockAll", FocusBlockerStore.isBlockAll(context));
        JSArray blocked = new JSArray();
        for (String pkg : FocusBlockerStore.getBlockedPackages(context)) blocked.put(pkg);
        result.put("blockedPackages", blocked);
        call.resolve(result);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallback);
        }
        call.resolve();
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallback);
        }
        call.resolve();
    }

    @PluginMethod
    public void openAppInfoSettings(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + context.getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        Intent launcherIntent = new Intent(Intent.ACTION_MAIN, null);
        launcherIntent.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> resolved = pm.queryIntentActivities(launcherIntent, 0);

        Set<String> seen = new HashSet<>();
        List<JSObject> apps = new ArrayList<>();
        for (ResolveInfo info : resolved) {
            ApplicationInfo appInfo = info.activityInfo.applicationInfo;
            String pkg = appInfo.packageName;
            if (pkg == null || pkg.equals(context.getPackageName()) || !seen.add(pkg)) continue;
            CharSequence label = pm.getApplicationLabel(appInfo);
            JSObject app = new JSObject();
            app.put("packageName", pkg);
            app.put("label", label != null ? label.toString() : pkg);
            apps.add(app);
        }
        Collections.sort(apps, (a, b) -> {
            try {
                return a.getString("label").compareToIgnoreCase(b.getString("label"));
            } catch (Exception e) {
                return 0;
            }
        });

        JSArray array = new JSArray();
        for (JSObject app : apps) array.put(app);
        JSObject result = new JSObject();
        result.put("apps", array);
        call.resolve(result);
    }

    @PluginMethod
    public void setBlockedApps(PluginCall call) {
        JSArray packages = call.getArray("packages");
        Set<String> set = new HashSet<>();
        if (packages != null) {
            for (int i = 0; i < packages.length(); i++) {
                try {
                    String pkg = packages.getString(i);
                    if (pkg != null && !pkg.isEmpty()) set.add(pkg);
                } catch (JSONException ignored) {
                    // Skip non-string entries.
                }
            }
        }
        FocusBlockerStore.setBlockedPackages(getContext(), set);
        call.resolve();
    }

    @PluginMethod
    public void setBlockAll(PluginCall call) {
        Boolean blockAll = call.getBoolean("blockAll", false);
        FocusBlockerStore.setBlockAll(getContext(), Boolean.TRUE.equals(blockAll));
        call.resolve();
    }

    @PluginMethod
    public void setLang(PluginCall call) {
        String lang = call.getString("lang", "en");
        FocusBlockerStore.setLang(getContext(), lang);
        call.resolve();
    }

    @PluginMethod
    public void setSessionActive(PluginCall call) {
        Context context = getContext();
        boolean isActive = Boolean.TRUE.equals(call.getBoolean("active", false));
        Long endsAtMs = call.getLong("endsAtMs", 0L);
        FocusBlockerStore.setSessionActive(
            context,
            isActive,
            endsAtMs != null ? endsAtMs : 0L
        );
        syncUsageWatcherService(context, isActive);
        call.resolve();
    }

    private void syncUsageWatcherService(Context context, boolean active) {
        Intent serviceIntent = new Intent(context, FocusUsageWatcherService.class);
        if (!active) {
            try {
                context.stopService(serviceIntent);
            } catch (Exception ignored) {
                // ignore
            }
            return;
        }
        if (isUsageAccessEnabled(context) && isOverlayEnabled(context)) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent);
                } else {
                    context.startService(serviceIntent);
                }
            } catch (Exception ignored) {
                // Android background FGS start restriction fallback
            }
        }
    }

    private boolean isUsageAccessEnabled(Context context) {
        try {
            AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName())
                : appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isOverlayEnabled(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            return Settings.canDrawOverlays(context);
        } catch (Exception e) {
            return false;
        }
    }

    private static final int TIMER_NOTIF_ID = 1004;
    private static final String TIMER_CHANNEL_ID = "focuzzz-timer-ongoing";

    /**
     * Ongoing timer notification with a live chronometer, so the elapsed /
     * remaining time keeps counting in the notification shade even while
     * the web UI is backgrounded or killed. A plain scheduled notification
     * is a static snapshot and appears frozen.
     */
    @PluginMethod
    public void showTimerNotification(PluginCall call) {
        Context context = getContext();
        String title = call.getString("title", "Focuzzz");
        String body = call.getString("body", "");
        long now = System.currentTimeMillis();
        long baseMs = call.getData().optLong("baseMs", now);
        boolean countdown = Boolean.TRUE.equals(call.getBoolean("countDown", false));
        String subtitle = call.getString("subtitle", "");
        String publicBody = call.getString("publicBody", "");
        String accent = call.getString("accent", "#7C3AED");
        int color = Color.parseColor(accent.matches("#[0-9a-fA-F]{6}") ? accent : "#7C3AED");

        NotificationManager manager =
            (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || !manager.areNotificationsEnabled()) {
            call.resolve();
            return;
        }
        if (countdown && baseMs <= now) {
            manager.cancel(TIMER_NOTIF_ID);
            call.resolve();
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                TIMER_CHANNEL_ID, "Focuzzz Active Timer", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Silent live countdown / count-up timer in the notification shade");
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            context, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Use the system chronometer so the timer runs with the WebView asleep.
        Notification.Builder builder = timerCard(context, title, body, subtitle, color,
            baseMs, countdown, contentIntent);
        Notification.Builder redacted = timerCard(context, title, publicBody, subtitle, color,
            baseMs, countdown, contentIntent);
        builder.setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(redacted.setVisibility(Notification.VISIBILITY_PUBLIC).build())
            .setStyle(new Notification.BigTextStyle().bigText(body));
        Bitmap cat = BitmapFactory.decodeResource(context.getResources(), R.drawable.ic_notif_cat);
        if (cat != null) builder.setLargeIcon(cat);
        try {
            manager.notify(TIMER_NOTIF_ID, builder.build());
            call.resolve();
        } catch (SecurityException disabled) {
            // Permission changed between the WebView check and the native call.
            call.resolve();
        }
    }

    private Notification.Builder timerCard(Context context, String title, String body, String subtitle,
            int color, long baseMs, boolean countdown, PendingIntent open) {
        Notification.Builder card = new Notification.Builder(context, TIMER_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_focuzzz)
            .setColor(color)
            .setCategory(Notification.CATEGORY_STATUS)
            .setSubText(subtitle)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(true)
            .setWhen(baseMs)
            .setUsesChronometer(true)
            .setChronometerCountDown(countdown);
        // Clear at zero even if Android suspends JavaScript until the next unlock.
        if (countdown) card.setTimeoutAfter(Math.max(1L, baseMs - System.currentTimeMillis()));
        return card;
    }

    @PluginMethod
    public void hideTimerNotification(PluginCall call) {
        NotificationManager manager = (NotificationManager)
            getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.cancel(TIMER_NOTIF_ID);
        call.resolve();
    }

    private boolean isAccessibilityEnabled(Context context) {
        String enabled = Settings.Secure.getString(
            context.getContentResolver(),
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        );
        if (TextUtils.isEmpty(enabled)) return false;
        ComponentName expected = new ComponentName(context, FocusBlockerService.class);
        TextUtils.SimpleStringSplitter splitter = new TextUtils.SimpleStringSplitter(':');
        splitter.setString(enabled);
        while (splitter.hasNext()) {
            ComponentName candidate = ComponentName.unflattenFromString(splitter.next());
            if (expected.equals(candidate)) return true;
        }
        return false;
    }
}
