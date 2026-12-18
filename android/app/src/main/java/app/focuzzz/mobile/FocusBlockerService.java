package app.focuzzz.mobile;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * Watches which app comes to the foreground. If a focus session is active
 * and that app is on the user's own block list, the block screen is shown
 * instead. It only reads the foreground package name from window-state
 * events — it never reads screen content, text, or input.
 */
public class FocusBlockerService extends AccessibilityService {
    private String lastBlockedPackage = null;
    private long lastBlockAtMs = 0;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence pkg = event.getPackageName();
        if (pkg == null) return;
        String packageName = pkg.toString().trim();
        if (packageName.isEmpty()) return;

        // Authoritative check: if Focuzzz MainActivity is currently resumed in the foreground,
        // NEVER trigger BlockActivity for any WebView/YouTube/overlay window event.
        // (getRootInActiveWindow() returns null when canRetrieveWindowContent="false".)
        if (FocusBlockerStore.isAppInForeground(this)) {
            return;
        }

        // Ignore transient non-app overlays (toasts, popups, IMEs, volume/status overlays)
        CharSequence cls = event.getClassName();
        if (cls != null) {
            String className = cls.toString();
            if (
                className.contains("Toast") ||
                className.contains("PopupWindow") ||
                className.contains("InputMethod") ||
                className.contains("VolumeDialog") ||
                className.contains("StatusBar")
            ) {
                return;
            }
        }

        // If Focuzzz itself is still the active root window (e.g. embedded YouTube video,
        // WebView fullscreen surface, or in-app dialog firing a transient window event),
        // NEVER trigger BlockActivity.
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root != null) {
                CharSequence rootPkg = root.getPackageName();
                boolean stillInFocuzzz = rootPkg != null && getPackageName().equals(rootPkg.toString());
                root.recycle();
                if (stillInFocuzzz) {
                    return;
                }
            }
        } catch (Exception ignored) {
            // Proceed safely to package checks
        }

        Log.d("FocuzzzBlocker", "window=" + packageName
            + " session=" + FocusBlockerStore.isSessionActive(this)
            + " blockAll=" + FocusBlockerStore.isBlockAll(this)
            + " blocked=" + FocusBlockerStore.getBlockedPackages(this));

        if (packageName.equals(launcherPackage())) return;
        if (!FocusBlockerStore.isBlocked(this, packageName)) {
            if (!packageName.equals(getPackageName())) lastBlockedPackage = null;
            return;
        }

        long now = System.currentTimeMillis();
        // Debounce repeated window events from the same blocked app.
        if (packageName.equals(lastBlockedPackage) && now - lastBlockAtMs < 1500) return;
        lastBlockedPackage = packageName;
        lastBlockAtMs = now;

        Intent intent = new Intent(this, BlockActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(BlockActivity.EXTRA_BLOCKED_PACKAGE, packageName);
        startActivity(intent);
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        Log.d("FocuzzzBlocker", "service-connected");
    }

    private String cachedLauncherPackage = null;

    private String launcherPackage() {
        if (cachedLauncherPackage != null) return cachedLauncherPackage;
        try {
            android.content.Intent home = new android.content.Intent(android.content.Intent.ACTION_MAIN);
            home.addCategory(android.content.Intent.CATEGORY_HOME);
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
    public void onInterrupt() {
        // Nothing to clean up: no state is held beyond the debounce fields.
    }
}
