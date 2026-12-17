package app.focuzzz.mobile;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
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
        JSObject result = new JSObject();
        result.put("accessibilityEnabled", isAccessibilityEnabled(context));
        result.put("sessionActive", FocusBlockerStore.isSessionActive(context));
        JSArray blocked = new JSArray();
        for (String pkg : FocusBlockerStore.getBlockedPackages(context)) blocked.put(pkg);
        result.put("blockedPackages", blocked);
        call.resolve(result);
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
    public void setSessionActive(PluginCall call) {
        Boolean active = call.getBoolean("active", false);
        Long endsAtMs = call.getLong("endsAtMs", 0L);
        FocusBlockerStore.setSessionActive(
            getContext(),
            Boolean.TRUE.equals(active),
            endsAtMs != null ? endsAtMs : 0L
        );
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
