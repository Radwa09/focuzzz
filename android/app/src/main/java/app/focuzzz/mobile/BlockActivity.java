package app.focuzzz.mobile;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Full-screen "back to focus" screen shown instead of a blocked app while
 * a focus session is running. Built in code so it needs no layout resources.
 */
public class BlockActivity extends Activity {
    public static final String EXTRA_BLOCKED_PACKAGE = "blocked_package";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String blockedPackage = getIntent() != null ? getIntent().getStringExtra(EXTRA_BLOCKED_PACKAGE) : null;
        String blockedLabel = labelFor(blockedPackage);
        boolean isAr = "ar".equals(FocusBlockerStore.getLang(this));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(72, 72, 72, 72);
        root.setBackgroundColor(Color.parseColor("#14101F"));

        TextView emoji = new TextView(this);
        emoji.setText("🐱");
        emoji.setTextSize(56);
        emoji.setGravity(Gravity.CENTER);
        root.addView(emoji);

        TextView title = new TextView(this);
        title.setText(isAr ? "وقت التركيز!" : "Focus Time!");
        title.setTextSize(28);
        title.setTextColor(Color.WHITE);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, 32, 0, 0);
        root.addView(title);

        TextView body = new TextView(this);
        if (isAr) {
            body.setText(
                blockedLabel != null
                    ? blockedLabel + " محظور لحد ما جلستك تخلص.\nارجع كمّل مذاكرتك، إنت قدّها 💪"
                    : "التطبيق ده محظور لحد ما جلستك تخلص.\nارجع كمّل مذاكرتك، إنت قدّها 💪"
            );
        } else {
            body.setText(
                blockedLabel != null
                    ? blockedLabel + " is blocked until your focus session ends.\nHead back and keep studying — you've got this 💪"
                    : "This app is blocked until your focus session ends.\nHead back and keep studying — you've got this 💪"
            );
        }
        body.setTextSize(16);
        body.setTextColor(Color.parseColor("#C9C2E0"));
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, 20, 0, 0);
        root.addView(body);

        Button back = new Button(this);
        back.setText(isAr ? "ارجع لـ Focuzzz" : "Back to Focuzzz");
        back.setTextSize(16);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        params.topMargin = 56;
        back.setLayoutParams(params);
        back.setOnClickListener(v -> goToFocuzzz());
        root.addView(back);

        setContentView(root);
    }

    private String labelFor(String packageName) {
        if (packageName == null) return null;
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
            CharSequence label = pm.getApplicationLabel(info);
            return label != null ? label.toString() : null;
        } catch (PackageManager.NameNotFoundException e) {
            return null;
        }
    }

    private void goToFocuzzz() {
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        startActivity(intent);
        finish();
    }

    @Override
    public void onBackPressed() {
        // Back goes to Focuzzz, not back into the blocked app.
        goToFocuzzz();
    }
}
