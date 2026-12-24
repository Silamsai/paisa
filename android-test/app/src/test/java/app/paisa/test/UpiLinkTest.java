package app.paisa.test;

import static org.junit.Assert.*;

import org.junit.Test;

public class UpiLinkTest {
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
