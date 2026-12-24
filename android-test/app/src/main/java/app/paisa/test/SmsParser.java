package app.paisa.test;

import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Reads the payment details out of a bank SMS. Plain Java, runs only on the phone. */
public final class SmsParser {
    private SmsParser() {}

    public static final class Payment {
        public final BigDecimal amount;
        public final boolean sent;
        /** Person, shop or UPI ID. Empty when the bank leaves it out. */
        public final String party;
        /** UPI reference number, used later to avoid double entries. May be empty. */
        public final String reference;

        Payment(BigDecimal amount, boolean sent, String party, String reference) {
            this.amount = amount;
            this.sent = sent;
            this.party = party;
            this.reference = reference;
        }
    }

    private static final int CI = Pattern.CASE_INSENSITIVE;

    // Messages that mention money but don't mean it has moved
    private static final Pattern NOT_A_PAYMENT = Pattern.compile(
            "\\bOTP\\b|one[- ]time password|verification code"
                    + "|\\brequest(?:ed|ing)?\\b.{0,30}\\b(?:money|payment|Rs|INR)|has requested|collect request"
                    + "|\\b(?:will|shall|to) be (?:auto-?)?(?:debited|credited|deducted)|\\bis due\\b|\\bdue (?:on|date|by)\\b"
                    + "|\\b(?:failed|declined|unsuccessful)\\b|could not be|not been (?:debited|processed)"
                    + "|pre-?approved|\\bcashback offer|\\bapply now\\b|\\bloan offer",
            CI | Pattern.DOTALL);

    private static final Pattern SENT = Pattern.compile(
            "\\b(?:debited|sent|paid|spent|withdrawn|transferred|deducted)\\b", CI);
    private static final Pattern RECEIVED = Pattern.compile(
            "\\b(?:credited|received|deposited)\\b", CI);

    private static final String NUMBER = "([0-9][0-9,]*(?:\\.[0-9]{1,2})?)";
    private static final Pattern AMOUNT = Pattern.compile("(?:\\bRs\\.?|\\bINR|₹)\\s*" + NUMBER, CI);
    // Some banks write "debited by 150.0" with no currency
    private static final Pattern BARE_AMOUNT =
            Pattern.compile("\\b(?:debited|credited)\\s+(?:by|for|with)\\s+" + NUMBER, CI);
    private static final Pattern BALANCE_BEFORE =
            Pattern.compile("(?:\\bbal(?:ance)?|\\blimit|\\blmt)\\b[^0-9]{0,20}$", CI);

    private static final Pattern REFERENCE = Pattern.compile(
            "(?:\\bUPI|\\bRef(?:erence)?|\\bRefno|\\bRRN|\\bUTR|\\bP2[AMP])[^0-9]{0,15}([0-9]{12})(?![0-9])", CI);

    private static final Pattern UPI_ID =
            Pattern.compile("(?<![A-Za-z0-9._-])([A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,31})\\b");
    private static final String NAME = "([A-Za-z][A-Za-z0-9 .&'*_-]{1,59}?)";
    private static final String NAME_END =
            "(?=\\s*(?:[\\n\\r;,(/]|\\.(?:\\s|$|[A-Z])|\\s-\\s?[A-Z]|$"
                    + "|\\b(?:on|via|ref(?:no|erence)?|upi|using|through|avl|not you|if not|credited)\\b))";
    private static final Pattern PAID_TO = Pattern.compile(
            "\\b(?:trf to|transfer(?:red)? to|paid to|sent to|to|at)\\s+(?:VPA\\s+)?" + NAME + NAME_END, CI);
    private static final Pattern CREDITED_NAME = Pattern.compile(
            "[;,]\\s*" + NAME + "\\s+credited\\b", CI);
    private static final Pattern RECEIVED_FROM = Pattern.compile(
            "\\b(?:from|by)\\s+(?:VPA\\s+)?" + NAME + NAME_END, CI);
    private static final Pattern UPI_PATH = Pattern.compile(
            "UPI/(?:P2[AMP]/)?[0-9]{12}/" + NAME + "(?=[/\\n\\r]|\\s{2}|$)", CI);
    private static final Pattern ACCOUNT_WORDS = Pattern.compile(
            "^(?:your|a/?c|ac|acct|account|vpa|upi|rs|inr|bank|block|report|stop)\\b|\\bbank (?:a/?c|ac|acct)\\b|\\bbank$", CI);

    /** Banks send from names such as AD-HDFCBK-S. A normal phone number is never a bank. */
    public static boolean isBusinessSender(String sender) {
        return sender != null
                && !sender.contains("@")
                && sender.matches("(?s).*[A-Za-z]{3,}.*");
    }

    /** Returns null when the message isn't a completed payment. */
    public static Payment parse(String message) {
        if (message == null || NOT_A_PAYMENT.matcher(message).find()) return null;

        int sentAt = firstMatch(SENT, message);
        int receivedAt = firstMatch(RECEIVED, message);
        if (sentAt < 0 && receivedAt < 0) return null;
        // "Acct debited; VINOD credited" is money sent, so the first word decides
        boolean sent = receivedAt < 0 || (sentAt >= 0 && sentAt < receivedAt);

        BigDecimal amount = findAmount(message);
        if (amount == null || amount.signum() <= 0) return null;

        // An account or a reference separates bank messages from adverts
        String reference = group(REFERENCE, message);
        boolean mentionsAccount = Pattern.compile("\\b(?:a/?c|acct|account|card|bank)\\b", CI)
                .matcher(message).find();
        if (reference.isEmpty() && !mentionsAccount) return null;

        return new Payment(amount, sent, findParty(message, sent), reference);
    }

    /** Hides every number and UPI ID so a message can be shared as a sample. Names can remain. */
    public static String mask(String message) {
        String hidden = UPI_ID.matcher(message).replaceAll("name@bank");
        hidden = hidden.replaceAll("(?i)(?:https?://|www\\.)\\S+", "[link]");
        return hidden.replaceAll("[0-9]", "9");
    }

    private static BigDecimal findAmount(String message) {
        Matcher m = AMOUNT.matcher(message);
        while (m.find()) {
            String before = message.substring(Math.max(0, m.start() - 30), m.start());
            if (!BALANCE_BEFORE.matcher(before).find()) return toAmount(m.group(1));
        }
        String bare = group(BARE_AMOUNT, message);
        return bare.isEmpty() ? null : toAmount(bare);
    }

    private static BigDecimal toAmount(String text) {
        return new BigDecimal(text.replace(",", ""));
    }

    private static String findParty(String message, boolean sent) {
        String upiPath = cleanName(group(UPI_PATH, message));
        if (!upiPath.isEmpty()) return upiPath;
        if (sent) {
            String credited = cleanName(group(CREDITED_NAME, message));
            if (!credited.isEmpty()) return credited;
        }
        Matcher id = UPI_ID.matcher(message);
        if (id.find()) return id.group(1);
        Matcher m = (sent ? PAID_TO : RECEIVED_FROM).matcher(message);
        while (m.find()) {
            String name = cleanName(m.group(1));
            if (!name.isEmpty()) return name;
        }
        return "";
    }

    private static String cleanName(String name) {
        String clean = name.trim().replaceAll("\\s+", " ");
        if (clean.length() < 2 || ACCOUNT_WORDS.matcher(clean).find()) return "";
        return clean;
    }

    private static int firstMatch(Pattern p, String s) {
        Matcher m = p.matcher(s);
        return m.find() ? m.start() : -1;
    }

    private static String group(Pattern p, String s) {
        Matcher m = p.matcher(s);
        return m.find() ? m.group(1) : "";
    }
}
