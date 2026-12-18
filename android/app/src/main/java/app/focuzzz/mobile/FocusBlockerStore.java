package app.focuzzz.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;

/**
 * Shared state between the Capacitor plugin (written from the web UI) and
 * the accessibility service (read on every foreground-app change).
 * Everything stays on-device; nothing here is sent anywhere.
 */
public final class FocusBlockerStore {
    private static final String PREFS = "focuzzz_focus_blocker";
    private static final String KEY_SESSION_ACTIVE = "session_active";
    private static final String KEY_SESSION_ENDS_AT = "session_ends_at_ms";
    private static final String KEY_BLOCKED_PACKAGES = "blocked_packages";
    private static final String KEY_BLOCK_ALL = "block_all";
    private static final String KEY_LANG = "app_lang";
    private static final String KEY_APP_FOREGROUND = "app_in_foreground";
    private static volatile boolean sAppInForeground = false;

    private FocusBlockerStore() {}

    public static void setAppInForeground(Context context, boolean inForeground) {
        sAppInForeground = inForeground;
        prefs(context).edit().putBoolean(KEY_APP_FOREGROUND, inForeground).apply();
    }

    public static boolean isAppInForeground(Context context) {
        return sAppInForeground || prefs(context).getBoolean(KEY_APP_FOREGROUND, false);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void setSessionActive(Context context, boolean active, long endsAtMs) {
        prefs(context).edit()
            .putBoolean(KEY_SESSION_ACTIVE, active)
            .putLong(KEY_SESSION_ENDS_AT, active ? endsAtMs : 0)
            .apply();
    }

    public static boolean isSessionActive(Context context) {
        SharedPreferences prefs = prefs(context);
        if (!prefs.getBoolean(KEY_SESSION_ACTIVE, false)) return false;
        long endsAtMs = prefs.getLong(KEY_SESSION_ENDS_AT, 0);
        // Failsafe: if the app was killed mid-session and never synced the
        // session end, blocking still lifts when the session would have ended.
        if (endsAtMs > 0 && System.currentTimeMillis() > endsAtMs) {
            prefs.edit().putBoolean(KEY_SESSION_ACTIVE, false).putLong(KEY_SESSION_ENDS_AT, 0).apply();
            return false;
        }
        return true;
    }

    public static void setBlockedPackages(Context context, Set<String> packages) {
        prefs(context).edit().putStringSet(KEY_BLOCKED_PACKAGES, new HashSet<>(packages)).apply();
    }

    public static Set<String> getBlockedPackages(Context context) {
        Set<String> stored = prefs(context).getStringSet(KEY_BLOCKED_PACKAGES, null);
        return stored == null ? new HashSet<>() : new HashSet<>(stored);
    }

    public static void setBlockAll(Context context, boolean blockAll) {
        prefs(context).edit().putBoolean(KEY_BLOCK_ALL, blockAll).apply();
    }

    public static boolean isBlockAll(Context context) {
        return prefs(context).getBoolean(KEY_BLOCK_ALL, false);
    }

    public static void setLang(Context context, String lang) {
        String normalized = "ar".equals(lang) ? "ar" : "en";
        prefs(context).edit().putString(KEY_LANG, normalized).apply();
    }

    public static String getLang(Context context) {
        String stored = prefs(context).getString(KEY_LANG, "en");
        return "ar".equals(stored) ? "ar" : "en";
    }

    // Never blocked even in block-everything mode: Focuzzz itself, Android WebView
    // (for in-app YouTube lesson videos), system UI, permission dialogs, keyboards/IMEs,
    // and phone/emergency apps.
    public static boolean isAlwaysAllowed(Context context, String packageName) {
        if (packageName == null || packageName.isEmpty()) return true;
        if (packageName.equals(context.getPackageName())) return true;
        switch (packageName) {
            case "android":
            case "com.android.systemui":
            case "com.android.dialer":
            case "com.google.android.dialer":
            case "com.android.emergency":
            case "com.android.server.telecom":
            case "com.google.android.webview":
            case "com.android.webview":
            case "com.huawei.webview":
            case "com.oplus.webview":
            case "com.coloros.webview":
            case "com.android.permissioncontroller":
            case "com.google.android.permissioncontroller":
            case "com.android.packageinstaller":
            case "com.google.android.packageinstaller":
            case "com.google.android.inputmethod.latin":
            case "com.samsung.android.honeyboard":
                return true;
            default:
                break;
        }
        // Always allow enabled keyboard / input method services
        try {
            android.view.inputmethod.InputMethodManager imm =
                (android.view.inputmethod.InputMethodManager) context.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) {
                for (android.view.inputmethod.InputMethodInfo info : imm.getEnabledInputMethodList()) {
                    if (packageName.equals(info.getPackageName())) return true;
                }
            }
        } catch (Exception ignored) {
            // Fall through
        }
        return false;
    }

    public static boolean isBlocked(Context context, String packageName) {
        if (packageName == null || packageName.isEmpty()) return false;
        if (isAlwaysAllowed(context, packageName)) return false;
        if (!isSessionActive(context)) return false;
        if (getBlockedPackages(context).contains(packageName)) return true;
        if (isBlockAll(context)) {
            // In block-everything mode, only block real launchable user apps — never
            // background system services, WebView helpers, or transient OS overlays.
            try {
                return context.getPackageManager().getLaunchIntentForPackage(packageName) != null;
            } catch (Exception e) {
                return false;
            }
        }
        return false;
    }
}
