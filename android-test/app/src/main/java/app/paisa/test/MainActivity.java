package app.paisa.test;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Telephony;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;

import java.util.ArrayList;
import java.util.List;

/** Two tests on one screen: paying from a QR code, and finding payments in bank SMS. */
public class MainActivity extends Activity {
    static final int REQUEST_PAY = 101;
    static final int REQUEST_SMS = 102;
    private static final int MAX_SAMPLES = 5;
    private static final long THIRTY_DAYS_MS = 30L * 24 * 60 * 60 * 1000;

    private EditText codeInput;
    private EditText amountInput;
    private TextView payee;
    private LinearLayout appList;
    private TextView results;
    private LinearLayout smsList;

    private String scannedCode = "";
    private String payingWith = "";
    private final List<String> samples = new ArrayList<>();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        buildScreen();
        if (state != null) {
            // Android may close this screen while the UPI app is open
            payingWith = state.getString("payingWith", "");
            showCode(state.getString("code", ""));
            amountInput.setText(state.getString("amount", ""));
        }
        results.setText(savedResults());
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("payingWith", payingWith);
        state.putString("code", scannedCode);
        state.putString("amount", amountInput.getText().toString());
    }

    // ---- Test 1: pay ----

    private void scan() {
        new IntentIntegrator(this)
                .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                .setPrompt("Point at a UPI QR code")
                .setBeepEnabled(false)
                .setOrientationLocked(false)
                .initiateScan();
    }

    void showCode(String code) {
        appList.removeAllViews();
        scannedCode = "";
        if (code.isEmpty()) {
            payee.setText("");
            return;
        }
        UpiLink link = UpiLink.parse(code);
        if (link == null) {
            payee.setText("That isn't a valid UPI code. Try another one.");
            return;
        }
        scannedCode = code;
        payee.setText(link.payeeName() + "\n" + link.payeeId()
                + (link.isShop() ? "\nShop QR" : "\nPersonal QR"));
        if (!link.amount().isEmpty()) amountInput.setText(link.amount());
        showUpiApps();
    }

    private void showUpiApps() {
        PackageManager pm = getPackageManager();
        List<ResolveInfo> apps =
                pm.queryIntentActivities(new Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay")), 0);
        if (apps.isEmpty()) {
            appList.addView(text("No UPI apps found on this phone.", 14));
            return;
        }
        appList.addView(text("UPI apps on this phone. Tap one to pay:", 14));
        for (ResolveInfo app : apps) {
            String name = app.loadLabel(pm).toString();
            String packageName = app.activityInfo.packageName;
            Button button = button(name, v -> pay(name, packageName));
            Drawable icon = app.loadIcon(pm);
            icon.setBounds(0, 0, dp(32), dp(32));
            button.setCompoundDrawables(icon, null, null, null);
            button.setCompoundDrawablePadding(dp(12));
            button.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
            appList.addView(button);
        }
    }

    private void pay(String appName, String packageName) {
        UpiLink link = UpiLink.parse(scannedCode);
        String uri = link == null ? null : link.payUri(amountInput.getText().toString());
        if (uri == null) {
            toast("Enter an amount, such as 1");
            return;
        }
        payingWith = appName + (link.isShop() ? ", shop" : ", personal");
        try {
            startActivityForResult(
                    new Intent(Intent.ACTION_VIEW, Uri.parse(uri)).setPackage(packageName), REQUEST_PAY);
        } catch (ActivityNotFoundException | SecurityException e) {
            addResult(payingWith + ": could not open");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_PAY) {
            String response = data == null ? null : data.getStringExtra("response");
            addResult(payingWith + ": " + explain(UpiLink.readStatus(response)));
            return;
        }
        IntentResult scan = IntentIntegrator.parseActivityResult(requestCode, resultCode, data);
        if (scan != null) {
            if (scan.getContents() != null) showCode(scan.getContents());
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private static String explain(String status) {
        switch (status) {
            case "SUCCESS":
                return "app reported SUCCESS";
            case "FAILED":
                return "app reported FAILED";
            case "PENDING":
                return "app reported PENDING, check it before paying again";
            default:
                return "no result sent back, check the UPI app";
        }
    }

    private String savedResults() {
        return getPreferences(MODE_PRIVATE).getString("results", "No payments tried yet.");
    }

    private void addResult(String line) {
        String old = getPreferences(MODE_PRIVATE).getString("results", "");
        String all = old.isEmpty() ? line : line + "\n" + old;
        getPreferences(MODE_PRIVATE).edit().putString("results", all).apply();
        results.setText(all);
    }

    // ---- Test 2: bank SMS ----

    private void checkSms() {
        List<String> needed = new ArrayList<>();
        needed.add(Manifest.permission.READ_SMS);
        needed.add(Manifest.permission.RECEIVE_SMS);
        if (Build.VERSION.SDK_INT >= 33) needed.add(Manifest.permission.POST_NOTIFICATIONS);
        needed.removeIf(p -> checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED);
        if (needed.isEmpty()) {
            showPayments();
        } else {
            requestPermissions(needed.toArray(new String[0]), REQUEST_SMS);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(requestCode, permissions, grants);
        if (requestCode != REQUEST_SMS) return;
        if (checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED) {
            showPayments();
        } else {
            smsList.removeAllViews();
            smsList.addView(text("SMS access is off. Turn it on in the phone's Settings, under "
                    + "Apps, Paisa Test, Permissions.", 14));
        }
    }

    private void showPayments() {
        smsList.removeAllViews();
        samples.clear();
        int found = 0;
        int missed = 0;
        String since = String.valueOf(System.currentTimeMillis() - THIRTY_DAYS_MS);
        try (Cursor c = getContentResolver().query(
                Telephony.Sms.Inbox.CONTENT_URI,
                new String[] {Telephony.Sms.ADDRESS, Telephony.Sms.BODY},
                Telephony.Sms.DATE + " > ?",
                new String[] {since},
                Telephony.Sms.DATE + " DESC")) {
            while (c != null && c.moveToNext()) {
                String body = c.getString(1);
                if (body == null || !SmsParser.isBusinessSender(c.getString(0))) continue;
                SmsParser.Payment p = SmsParser.parse(body);
                if (p != null) {
                    found++;
                    smsList.addView(text(SmsReceiver.describe(p)
                            + (p.party.isEmpty() ? " (name not in SMS)" : ""), 15));
                    addSample(body);
                } else if (body.toLowerCase().contains("debited")
                        && !body.toLowerCase().contains("otp")) {
                    missed++;
                    addSample(body);
                }
            }
        }
        smsList.addView(text(found + " payments found in the last 30 days. "
                + missed + " other messages mention a debit but weren't counted.", 14), 0);
        if (!samples.isEmpty()) {
            smsList.addView(button("Copy sample messages with numbers hidden", v -> copySamples()), 1);
        }
    }

    private void addSample(String body) {
        String hidden = SmsParser.mask(body);
        if (samples.size() < MAX_SAMPLES && !samples.contains(hidden)) samples.add(hidden);
    }

    private void copySamples() {
        copy(String.join("\n\n", samples));
        toast("Copied. Names may still show, so check before sending.");
    }

    // ---- Screen ----

    private void buildScreen() {
        LinearLayout page = column();
        page.setPadding(dp(20), dp(20), dp(20), dp(40));

        page.addView(heading("1. Pay test"));
        page.addView(button("Scan QR code", v -> scan()));
        codeInput = input("Or paste a UPI ID", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        page.addView(codeInput);
        page.addView(button("Use this UPI ID", v -> showCode(codeInput.getText().toString().trim())));
        payee = text("", 16);
        page.addView(payee);
        amountInput = input("Amount in rupees", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        page.addView(amountInput);
        appList = column();
        page.addView(appList);
        page.addView(text("Results", 16));
        results = text("", 14);
        page.addView(results);
        page.addView(button("Copy results", v -> {
            copy(results.getText().toString());
            toast("Copied");
        }));

        page.addView(heading("2. Bank SMS test"));
        page.addView(text("Messages are read only on this phone. This app has no internet access.", 14));
        page.addView(button("Find payments in my SMS", v -> checkSms()));
        smsList = column();
        page.addView(smsList);

        ScrollView scroll = new ScrollView(this);
        scroll.setFitsSystemWindows(true);
        scroll.setBackgroundColor(Color.WHITE);
        scroll.addView(page);
        setContentView(scroll);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    }

    private LinearLayout column() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        return layout;
    }

    private TextView text(String value, int size) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(Color.rgb(15, 23, 42));
        view.setPadding(0, dp(8), 0, dp(8));
        return view;
    }

    private TextView heading(String value) {
        TextView view = text(value, 22);
        view.setPadding(0, dp(24), 0, dp(8));
        return view;
    }

    private EditText input(String hint, int type) {
        EditText view = new EditText(this);
        view.setHint(hint);
        view.setInputType(type);
        view.setMinHeight(dp(48));
        return view;
    }

    private Button button(String label, View.OnClickListener onClick) {
        Button view = new Button(this);
        view.setText(label);
        view.setAllCaps(false);
        view.setMinHeight(dp(52));
        view.setOnClickListener(onClick);
        return view;
    }

    private void copy(String value) {
        getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Paisa Test", value));
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
