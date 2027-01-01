package id.deckhp;
import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.*;

public class Main extends Activity {
    SharedPreferences pref;
    WebView web;

    public void onCreate(Bundle state) {
        super.onCreate(state);
        pref = getPreferences(MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (pref.contains("host")) connect(); else form(null);
    }

    EditText field(LinearLayout box, String hint, String value) {
        EditText e = new EditText(this);
        e.setHint(hint); e.setText(value); e.setSingleLine();
        box.addView(e);
        return e;
    }

    void form(String error) {
        web = null;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(60, 100, 60, 60);
        TextView title = new TextView(this);
        title.setTextSize(20);
        title.setText(error != null ? error : "Isi alamat dan kode yang tampil di PC");
        box.addView(title);
        final EditText host = field(box, "Alamat PC, mis. 192.168.1.10", pref.getString("host", ""));
        final EditText code = field(box, "Kode", pref.getString("code", ""));
        Button ok = new Button(this);
        ok.setText("Sambungkan");
        ok.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                String h = host.getText().toString().trim(), c = code.getText().toString().trim().toLowerCase();
                if (h.length() == 0 || c.length() == 0) return;
                pref.edit().putString("host", h).putString("code", c).apply();
                connect();
            }
        });
        box.addView(ok);
        setContentView(box);
    }

    void connect() {
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " DeckApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @SuppressWarnings("deprecation")
            public void onReceivedError(WebView v, int code, String text, String url) {
                if (v == web) form("PC tidak terhubung. Cek program di PC dan WiFi.");
            }
        });
        setContentView(web);
        web.loadUrl("http://" + pref.getString("host", "") + ":8765/#" + pref.getString("code", ""));
    }

    public void onBackPressed() {
        if (web != null) form(null); else super.onBackPressed();
    }

    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
}
