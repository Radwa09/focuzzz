package app.focuzzz.mobile;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Keep the Capacitor WebView on the bundled app throughout the OAuth round trip. */
@CapacitorPlugin(name = "AuthBrowser")
public class AuthBrowserPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        Uri uri = Uri.parse(call.getString("url", ""));
        if (!"https".equals(uri.getScheme()) || !"/auth/v1/authorize".equals(uri.getPath())
                || !"google".equals(uri.getQueryParameter("provider"))
                || !"app.focuzzz.mobile://auth/callback".equals(uri.getQueryParameter("redirect_to"))
                || uri.getUserInfo() != null || uri.getHost() == null
                || !uri.getHost().endsWith(".supabase.co")) {
            call.reject("Invalid sign-in URL");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException error) {
            call.reject("No browser available", error);
        }
    }
}
