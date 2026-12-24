package app.paisa.test;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Map;

/** Finds the QR code in a saved picture. */
final class QrImage {
    private static final int MAX_SIDE = 2000;
    private static final Map<DecodeHintType, ?> HINTS =
            Collections.singletonMap(DecodeHintType.TRY_HARDER, Boolean.TRUE);

    private QrImage() {}

    /** Returns null when the picture can't be opened or has no readable QR code. */
    static String read(ContentResolver resolver, Uri picture) {
        try {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            try (InputStream in = resolver.openInputStream(picture)) {
                BitmapFactory.decodeStream(in, null, options);
            }
            int side = Math.max(options.outWidth, options.outHeight);
            options.inJustDecodeBounds = false;
            options.inSampleSize = 1;
            while (side / options.inSampleSize > MAX_SIDE) options.inSampleSize *= 2;
            Bitmap bitmap;
            try (InputStream in = resolver.openInputStream(picture)) {
                bitmap = BitmapFactory.decodeStream(in, null, options);
            }
            if (bitmap == null) return null;
            int width = bitmap.getWidth();
            int height = bitmap.getHeight();
            int[] pixels = new int[width * height];
            bitmap.getPixels(pixels, 0, width, 0, 0, width, height);
            return decode(pixels, width, height);
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    static String decode(int[] pixels, int width, int height) {
        LuminanceSource source = new RGBLuminanceSource(width, height, pixels);
        // The inverted copy covers light-on-dark codes, such as dark mode screenshots
        for (LuminanceSource s : new LuminanceSource[] {source, source.invert()}) {
            for (BinaryBitmap b : new BinaryBitmap[] {
                    new BinaryBitmap(new HybridBinarizer(s)), new BinaryBitmap(new GlobalHistogramBinarizer(s))}) {
                try {
                    return new QRCodeReader().decode(b, HINTS).getText();
                } catch (ReaderException e) {
                    // Try the next way of reading it
                }
            }
        }
        return null;
    }
}
