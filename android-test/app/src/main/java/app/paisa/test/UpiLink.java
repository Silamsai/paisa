package app.paisa.test;

import java.io.UnsupportedEncodingException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** Reads a UPI QR code and builds the payment request sent to a UPI app. */
public final class UpiLink {
    private static final String ID = "[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}";

    private final Map<String, String> fields;
    private final String rawQuery;

    private UpiLink(Map<String, String> fields, String rawQuery) {
        this.fields = fields;
        this.rawQuery = rawQuery;
    }

    /** Returns null for anything that isn't a clear, single-payee UPI payment. */
    public static UpiLink parse(String text) {
        if (text == null) return null;
        String value = text.trim();
        Map<String, String> fields = new LinkedHashMap<>();
        if (value.matches(ID)) {
            fields.put("pa", value);
            return new UpiLink(fields, "");
        }
        if (!value.toLowerCase(Locale.ROOT).startsWith("upi://pay?") || value.contains("#")) return null;
        String query = value.substring(value.indexOf('?') + 1);
        for (String part : query.split("&")) {
            if (part.isEmpty()) continue;
            int eq = part.indexOf('=');
            String key = decode(eq < 0 ? part : part.substring(0, eq)).trim().toLowerCase(Locale.ROOT);
            // Two payees in one code could show one person and pay another
            if (fields.containsKey(key)) return null;
            fields.put(key, eq < 0 ? "" : decode(part.substring(eq + 1)).trim());
        }
        String id = fields.get("pa");
        return id != null && id.matches(ID) ? new UpiLink(fields, query) : null;
    }

    public String payeeId() {
        return get("pa");
    }

    public String payeeName() {
        String name = get("pn");
        return name.isEmpty() ? payeeId() : name;
    }

    public String amount() {
        BigDecimal amount = toAmount(get("am"));
        return amount == null ? "" : amount.toPlainString();
    }

    /** Personal codes carry mc=0000, so only a real category code or merchant ID counts. */
    public boolean isShop() {
        return !get("mc").matches("0*") || !get("mid").isEmpty();
    }

    /** Returns null when the amount isn't valid. */
    public String payUri(String amountText) {
        BigDecimal amount = toAmount(amountText);
        if (amount == null) return null;
        BigDecimal original = toAmount(get("am"));
        // A signed shop code must be passed on exactly as scanned
        if (isShop() && !get("sign").isEmpty() && original != null && original.compareTo(amount) == 0) {
            return "upi://pay?" + rawQuery;
        }
        StringBuilder uri = new StringBuilder("upi://pay?pa=").append(encode(payeeId()).replace("%40", "@"));
        uri.append("&pn=").append(encode(payeeName()));
        if (isShop()) {
            for (String key : new String[] {"mc", "mid", "msid", "mtid", "tr", "orgid"}) {
                if (!get(key).isEmpty()) uri.append('&').append(key).append('=').append(encode(get(key)));
            }
        }
        return uri.append("&am=").append(amount.toPlainString()).append("&cu=INR").toString();
    }

    /** Reads the reply a UPI app sends back. Anything unclear is UNKNOWN, never success. */
    public static String readStatus(String response) {
        if (response == null) return "UNKNOWN";
        for (String part : response.split("&")) {
            int eq = part.indexOf('=');
            if (eq < 0 || !part.substring(0, eq).trim().equalsIgnoreCase("status")) continue;
            String status = part.substring(eq + 1).trim().toUpperCase(Locale.ROOT);
            if (status.equals("SUCCESS") || status.equals("S")) return "SUCCESS";
            if (status.equals("SUBMITTED") || status.equals("PENDING")) return "PENDING";
            if (status.startsWith("FAIL") || status.equals("F")) return "FAILED";
        }
        return "UNKNOWN";
    }

    private static BigDecimal toAmount(String text) {
        if (text == null || !text.trim().matches("[0-9]{1,7}(?:\\.[0-9]{1,2})?")) return null;
        BigDecimal amount = new BigDecimal(text.trim()).setScale(2, RoundingMode.UNNECESSARY);
        return amount.signum() > 0 ? amount : null;
    }

    private String get(String key) {
        String value = fields.get(key);
        return value == null ? "" : value;
    }

    private static String decode(String s) {
        try {
            return URLDecoder.decode(s, "UTF-8");
        } catch (IllegalArgumentException | UnsupportedEncodingException e) {
            return s;
        }
    }

    private static String encode(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new AssertionError(e);
        }
    }
}
