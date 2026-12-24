package app.paisa.test;

import static org.junit.Assert.*;

import org.junit.Test;

/** Messages are made up in the usual style of each bank, not copied from real accounts. */
public class ParserTest {
    private static void check(String sms, String amount, boolean sent, String party, String ref) {
        SmsParser.Payment p = SmsParser.parse(sms);
        assertNotNull("not recognised: " + sms, p);
        assertEquals(0, new java.math.BigDecimal(amount).compareTo(p.amount));
        assertEquals("direction: " + sms, sent, p.sent);
        assertEquals(party, p.party);
        assertEquals(ref, p.reference);
    }

    @Test public void sentPayments() {
        check("Dear UPI user A/C X1234 debited by 150.0 on date 24Dec26 trf to VINOD KUMAR Refno 634512345678. If not u? call 1800111109. -SBI", "150", true, "VINOD KUMAR", "634512345678");
        check("Sent Rs.150.00\nFrom HDFC Bank A/C *1234\nTo VINOD KUMAR\nOn 24/12/26\nRef 634512345678\nNot You?\nCall 18002586161", "150", true, "VINOD KUMAR", "634512345678");
        check("ICICI Bank Acct XX123 debited for Rs 1,150.50 on 24-Dec-26; VINOD KUMAR credited. UPI:634512345678. Call 18002662 for dispute.", "1150.50", true, "VINOD KUMAR", "634512345678");
        check("INR 150.00 debited\nA/c no. XX1234\n24-12-26, 10:10:10\nUPI/P2M/634512345678/TEA SHOP\nNot you? SMS BLOCKUPI", "150", true, "TEA SHOP", "634512345678");
        check("Sent Rs.150.00 from Kotak Bank AC X1234 to vinod@ybl on 24-12-26.UPI Ref 634512345678. Not you, call", "150", true, "vinod@ybl", "634512345678");
        check("Rs.150.00 debited from A/c XX1234 on 24-12-26. Avl Bal Rs.9,000.00", "150", true, "", "");
    }

    @Test public void receivedPayments() {
        check("Dear SBI User, your A/c X1234-credited by Rs.500 on 24Dec26 transfer from RAM KUMAR Ref No 634512345679 -SBI", "500", false, "RAM KUMAR", "634512345679");
        check("Rs.500.00 credited to HDFC Bank A/c XX1234 on 24-12-26 from VPA ram@okaxis (UPI 634512345679)", "500", false, "ram@okaxis", "634512345679");
    }

    @Test public void balanceIsNotTheAmount() {
        check("Avl Bal Rs.9,000.00. A/c XX1234 debited by Rs.75.00 on 24-12-26", "75", true, "", "");
    }

    @Test public void otherMessagesAreIgnored() {
        for (String sms : new String[] {
            "123456 is your OTP for payment of Rs.500 at SHOP from A/c XX1234",
            "VINOD has requested money from you on Google Pay. On approving, Rs.500 will be debited from your account",
            "Rs.999 will be debited from A/c XX1234 on 28-12-26 for NETFLIX mandate",
            "Your UPI payment of Rs.150 from A/c XX1234 failed. Any amount debited will be returned",
            "You can get Rs.5,00,000 credited today! Pre-approved loan. Apply now",
            "Your credit card bill of Rs.4,000 is due on 28-12-26. Paid already? Ignore",
            "Hello, see you at 5", "",
        }) assertNull("should be ignored: " + sms, SmsParser.parse(sms));
        assertNull(SmsParser.parse(null));
    }

    @Test public void onlyBusinessSenders() {
        assertTrue(SmsParser.isBusinessSender("AD-HDFCBK-S"));
        assertFalse(SmsParser.isBusinessSender("+919876543210"));
        assertFalse(SmsParser.isBusinessSender("someone@mail.com"));
        assertFalse(SmsParser.isBusinessSender(null));
    }

    @Test public void maskHidesNumbersAndIds() {
        String m = SmsParser.mask("Sent Rs.150.00 from A/C 1234 to 9876543210@ybl Ref 634512345678 http://x.co/ab1");
        assertFalse(m, m.matches("(?s).*[0-8].*"));
        assertFalse(m, m.contains("ybl") || m.contains("x.co"));
    }

    @Test public void upiCodes() {
        UpiLink friend = UpiLink.parse("upi://pay?pa=friend@ybl&pn=My%20Friend&mc=0000&mode=02&purpose=00");
        assertFalse(friend.isShop());
        assertEquals("upi://pay?pa=friend@ybl&pn=My%20Friend&am=1.00&cu=INR", friend.payUri("1"));
        UpiLink shop = UpiLink.parse("upi://pay?pa=shop@ybl&pn=Tea%20Shop&mc=5411&tr=AB1");
        assertTrue(shop.isShop());
        assertEquals("upi://pay?pa=shop@ybl&pn=Tea%20Shop&mc=5411&tr=AB1&am=20.50&cu=INR", shop.payUri("20.5"));
        String signed = "pa=shop@ybl&pn=S&mc=5411&am=10&sign=abc%2B";
        assertEquals("upi://pay?" + signed, UpiLink.parse("upi://pay?" + signed).payUri("10"));
        assertFalse(UpiLink.parse("upi://pay?" + signed).payUri("11").contains("sign"));
        assertFalse(UpiLink.parse("friend@okaxis").isShop());
        for (String bad : new String[] {"upi://pay?pa=a1@ybl&PA=b1@ybl", "upi://pay?pa=a1@ybl&%70a=b1@ybl", "https://x.com", "upi://pay?pa=a1@ybl#Intent;end", "", null})
            assertNull(bad, UpiLink.parse(bad));
        for (String bad : new String[] {"", "0", "-1", "1.234", "abc", null}) assertNull(friend.payUri(bad));
    }

    @Test public void unclearRepliesAreNeverSuccess() {
        assertEquals("SUCCESS", UpiLink.readStatus("txnId=1&responseCode=00&Status=SUCCESS&txnRef=2"));
        assertEquals("FAILED", UpiLink.readStatus("Status=FAILURE&txnId="));
        assertEquals("PENDING", UpiLink.readStatus("Status=Submitted"));
        for (String r : new String[] {null, "", "txnRef=SUCCESS", "Status=", "Status=UNSUCCESSFUL"})
            assertEquals("UNKNOWN", UpiLink.readStatus(r));
    }
}
