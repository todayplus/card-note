package kr.todayplus.cardnote;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 결제 알림만 골라 이 앱 안에 최근 30일치를 보관한다. */
final class Store {
    static final long KEEP = 30L * 86400000L;
    private static final int MAX = 400, MAX_BYTES = 90000;
    private static final Pattern MONEY = Pattern.compile("\\d[\\d,]*\\s*원|(USD|JPY|EUR|CNY|GBP|VND|THB|TWD|HKD|SGD|AUD|US\\$)\\s?[\\d,.]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern ACT = Pattern.compile("승인|취소|결제|출금|사용");
    private static final Pattern FROM = Pattern.compile("카드|체크|뱅크|페이|Pay|월렛|IBK|NH|KB|토스|신한|삼성|현대|롯데|하나|우리", Pattern.CASE_INSENSITIVE);
    private static final Pattern SKIP = Pattern.compile("\\(광고\\)|인증번호|본인확인|명세서|결제\\s?예정|청구금액");

    private Store() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("store", Context.MODE_PRIVATE); }

    static boolean isPayment(String s) {
        return MONEY.matcher(s).find() && ACT.matcher(s).find() && FROM.matcher(s).find() && !SKIP.matcher(s).find();
    }

    static synchronized void add(Context c, String text, long when, String pkg) {
        try {
            JSONArray old = load(c), out = new JSONArray();
            long from = System.currentTimeMillis() - KEEP;
            int start = Math.max(0, old.length() - MAX + 1);
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.getJSONObject(i);
                // 같은 알림이 다시 올라온 경우(묶음 알림 갱신)는 한 번만 담는다
                if (o.getString("t").equals(text) && Math.abs(when - o.getLong("s")) < 600000L) return;
                if (i >= start && o.getLong("s") >= from) out.put(o);
            }
            out.put(new JSONObject().put("t", text).put("s", when).put("p", pkg));
            prefs(c).edit().putString("items", out.toString()).commit();
        } catch (JSONException e) { /* 한 건을 못 담아도 다음 알림은 계속 받는다 */ }
    }

    static synchronized JSONArray load(Context c) {
        try { return new JSONArray(prefs(c).getString("items", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    static synchronized void clear(Context c) { prefs(c).edit().remove("items").commit(); }

    /** 웹앱이 처음 연결할 때 확인하는 이 기기만의 열쇠. */
    static String key(Context c) {
        String k = prefs(c).getString("key", null);
        if (k == null) {
            byte[] b = new byte[18];
            new SecureRandom().nextBytes(b);
            k = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
            prefs(c).edit().putString("key", k).commit();
        }
        return k;
    }

    /** 최근 것부터 담아 주소의 # 뒤에 붙인다. # 뒤는 서버로 전송되지 않는다. */
    static String payload(Context c) throws JSONException {
        JSONArray all = load(c), pick = new JSONArray();
        long from = System.currentTimeMillis() - KEEP;
        int size = 0;
        for (int i = all.length() - 1; i >= 0; i--) {
            JSONObject o = all.getJSONObject(i);
            size += o.toString().getBytes(StandardCharsets.UTF_8).length;
            if (size > MAX_BYTES) break;
            if (o.getLong("s") >= from) pick.put(o);
        }
        String json = new JSONObject().put("k", key(c)).put("i", pick).toString();
        return Base64.encodeToString(json.getBytes(StandardCharsets.UTF_8), Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }
}
