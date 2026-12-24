package app.paisa.test;

import static org.junit.Assert.*;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;

import org.junit.Test;

import java.util.Arrays;

public class QrImageTest {
    private static final String CODE = "upi://pay?pa=friend@ybl&pn=My%20Friend&mc=0000&mode=02&purpose=00";

    /** A phone screenshot with the code partway down the screen. */
    private static int[] screenshot(int dark, int light) throws Exception {
        BitMatrix qr = new QRCodeWriter().encode(CODE, BarcodeFormat.QR_CODE, 600, 600);
        int[] pixels = new int[1080 * 2400];
        Arrays.fill(pixels, light);
        for (int y = 0; y < 600; y++) {
            for (int x = 0; x < 600; x++) if (qr.get(x, y)) pixels[(y + 700) * 1080 + x + 240] = dark;
        }
        return pixels;
    }

    @Test public void readsScreenshots() throws Exception {
        assertEquals(CODE, QrImage.decode(screenshot(0xFF000000, 0xFFFFFFFF), 1080, 2400));
        assertEquals("purple code", CODE, QrImage.decode(screenshot(0xFF5F259F, 0xFFFFFFFF), 1080, 2400));
        assertEquals("light on dark", CODE, QrImage.decode(screenshot(0xFFFFFFFF, 0xFF101010), 1080, 2400));
    }

    @Test public void pictureWithoutCode() {
        assertNull(QrImage.decode(new int[1080 * 2400], 1080, 2400));
    }
}
