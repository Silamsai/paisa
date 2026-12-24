package app.paisa.test;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/** Runs when an SMS arrives, even if the app is closed. Shows a notification for payments only. */
public class SmsReceiver extends BroadcastReceiver {
    private static final String CHANNEL = "payments";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0 || parts[0] == null) return;

        // Long messages arrive in several parts
        StringBuilder body = new StringBuilder();
        for (SmsMessage part : parts) {
            if (part != null && part.getMessageBody() != null) body.append(part.getMessageBody());
        }
        if (!SmsParser.isBusinessSender(parts[0].getOriginatingAddress())) return;
        SmsParser.Payment payment = SmsParser.parse(body.toString());
        if (payment != null) notifyPayment(context, payment);
    }

    static String describe(SmsParser.Payment p) {
        String party = p.party.isEmpty() ? "" : (p.sent ? " to " : " from ") + p.party;
        return "₹" + p.amount.toPlainString() + (p.sent ? " sent" : " received") + party;
    }

    private static void notifyPayment(Context context, SmsParser.Payment payment) {
        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(
                new NotificationChannel(CHANNEL, "Payments", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(
                context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_notify_more)
                .setContentTitle(describe(payment))
                .setContentText("Found by Paisa Test from your bank SMS")
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentIntent(open)
                .setAutoCancel(true)
                .build();
        manager.notify((int) (System.currentTimeMillis() & 0x7fffffff), notification);
    }
}
