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

    private FocusBlockerStore() {}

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

    public static boolean isBlocked(Context context, String packageName) {
        if (packageName == null) return false;
        if (packageName.equals(context.getPackageName())) return false;
        return isSessionActive(context) && getBlockedPackages(context).contains(packageName);
    }
}
