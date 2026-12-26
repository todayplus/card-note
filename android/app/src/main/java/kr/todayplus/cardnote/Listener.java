package kr.todayplus.cardnote;

import android.app.Notification;
import android.os.Bundle;
import android.os.Parcelable;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

public class Listener extends NotificationListenerService {
    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.getPackageName().equals(getPackageName())) return;
        Notification n = sbn.getNotification();
        if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle x = n.extras;
        if (x == null) return;
        String title = str(x.getCharSequence(Notification.EXTRA_TITLE));
        String text = str(x.getCharSequence(Notification.EXTRA_TEXT));
        String big = str(x.getCharSequence(Notification.EXTRA_BIG_TEXT));
        if (big.length() > text.length()) text = big;
        // 문자·카카오톡 대화형 알림은 마지막 메시지에 전체 내용이 들어 있다
        Parcelable[] ms = x.getParcelableArray(Notification.EXTRA_MESSAGES);
        if (ms != null && ms.length > 0 && ms[ms.length - 1] instanceof Bundle) {
            String last = str(((Bundle) ms[ms.length - 1]).getCharSequence("text"));
            if (!last.isEmpty()) text = last;
        }
        String all = (title.matches("[\\d\\-+ ]*") ? "" : title + "\n") + text;
        if (all.length() > 1000) all = all.substring(0, 1000);
        if (Store.isPayment(all)) Store.add(this, all, sbn.getPostTime(), sbn.getPackageName());
    }

    private static String str(CharSequence s) { return s == null ? "" : s.toString().trim(); }
}
