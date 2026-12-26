package app.focuzzz.mobile;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusBlockerPlugin.class);
        registerPlugin(AuthBrowserPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Apply exact OS system bar & display cutout insets so the WebView never overlaps
        // the status bar, camera notch, or Android gesture navigation bar on any device.
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.parseColor("#0A0A0B"));
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        FocusBlockerStore.setAppInForeground(this, true);
    }

    @Override
    public void onPause() {
        FocusBlockerStore.setAppInForeground(this, false);
        super.onPause();
    }
}
