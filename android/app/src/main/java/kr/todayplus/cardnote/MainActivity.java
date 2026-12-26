package kr.todayplus.cardnote;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONException;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://todayplus.github.io/card-note/";
    private boolean fresh;

    @Override protected void onCreate(Bundle b) { super.onCreate(b); fresh = b == null; }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); fresh = true; }

    @Override
    protected void onResume() {
        super.onResume();
        boolean go = fresh && allowed() && Store.prefs(this).getBoolean("linked", false);
        fresh = false;
        if (go) { send(); return; }   // 한 번 연결한 뒤에는 아이콘을 누르면 바로 카드노트가 열린다
        draw();
    }

    private boolean allowed() {
        String s = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(new ComponentName(this, Listener.class).flattenToString());
    }

    private void send() {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL + "#in=" + Store.payload(this)));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            Store.prefs(this).edit().putBoolean("linked", true).apply();
            finish();
        } catch (JSONException | ActivityNotFoundException e) {
            Toast.makeText(this, "카드노트를 열지 못했습니다. 브라우저가 있는지 확인하세요.", Toast.LENGTH_LONG).show();
            draw();
        }
    }

    private void draw() {
        int p = (int) (24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(p, p, p, p);
        boolean on = allowed();
        text(box, on ? "결제 알림을 감지하고 있습니다" : "알림 읽기를 허용해 주세요", 22);
        text(box, on ? "최근 30일 안에 모은 결제 알림 " + Store.load(this).length() + "건" : "문자, 카카오톡, 카드 앱의 알림 가운데 결제 알림만 골라 이 폰에 보관합니다. 인터넷 권한이 없어 밖으로 보낼 수 없습니다.", 16);
        if (on) button(box, "카드노트로 보내기", v -> send());
        button(box, on ? "알림 읽기 설정" : "알림 읽기 허용", v -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
        if (!on) button(box, "켜지지 않으면: 앱 정보 열기", v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
        if (on) button(box, "모은 알림 비우기", v -> { Store.clear(this); draw(); });
        ScrollView s = new ScrollView(this);
        s.addView(box);
        s.setOnApplyWindowInsetsListener((v, in) -> { v.setPadding(0, in.getSystemWindowInsetTop(), 0, in.getSystemWindowInsetBottom()); return in; });
        setContentView(s);
    }

    private void text(LinearLayout box, String s, int sp) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setPadding(0, 0, 0, 32);
        box.addView(t);
    }

    private void button(LinearLayout box, String s, View.OnClickListener f) {
        Button b = new Button(this);
        b.setText(s); b.setAllCaps(false); b.setOnClickListener(f);
        box.addView(b);
    }
}
