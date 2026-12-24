import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, ImageUp, ScanLine } from 'lucide-react';
import { parseUpiQrPayload, type ParsedUpiQr } from '../lib/upi';

interface QrScannerPanelProps {
  onScanned: (data: ParsedUpiQr) => void;
}

async function readCameraPermission(): Promise<PermissionState> {
  try {
    const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
    return status.state;
  } catch {
    return 'prompt'; // Some browsers can't report camera permission
  }
}

export function QrScannerPanel({ onScanned }: QrScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const mountedRef = useRef(true);

  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualRaw, setManualRaw] = useState('');
  const [camera, setCamera] = useState<'checking' | 'ask' | 'blocked' | 'allowed'>('checking');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const handleDecoded = useCallback(
    (rawText: string) => {
      const parsed = parseUpiQrPayload(rawText);
      if (!parsed) {
        setError('That QR code is not a valid UPI payment code. Try a shop or friend UPI QR.');
        return false;
      }
      stopCamera();
      setError(null);
      onScanned(parsed);
      return true;
    },
    [onScanned, stopCamera],
  );

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera access is not available in this browser. Upload a QR photo instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      // The user may have left this screen while the permission prompt was open
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      setCamera('allowed');
      setScanning(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      const tick = () => {
        const v = videoRef.current;
        const c = canvasRef.current;
        if (!v || !c || !streamRef.current) return;

        if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const imageData = ctx.getImageData(0, 0, c.width, c.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data) {
              const accepted = handleDecoded(code.data);
              if (accepted) return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stopCamera();
      const msg = 'Could not start the camera. Try uploading a screenshot or photo of the QR code.';
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        // Closing the prompt also lands here, so ask the browser if it is really blocked
        const state = await readCameraPermission();
        if (mountedRef.current) setCamera(state === 'denied' ? 'blocked' : 'ask');
        return;
      }
      setError(msg);
    }
  };

  // Start at once if the camera is already allowed; otherwise explain before the browser asks
  useEffect(() => {
    void readCameraPermission().then((state) => {
      if (!mountedRef.current) return;
      if (state === 'granted') {
        setCamera('allowed');
        void startCamera();
      } else {
        setCamera(state === 'denied' ? 'blocked' : 'ask');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setError('Could not read the selected image.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data.data, data.width, data.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!code?.data) {
          setError('No QR code detected in that image. Try a clearer, closer photo.');
          return;
        }
        handleDecoded(code.data);
      };
      img.onerror = () => setError('Could not load that image file.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleManualPaste = (e: React.FormEvent) => {
    e.preventDefault();
    handleDecoded(manualRaw);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Scan & pay any UPI QR code
        </h2>
        <p className="hidden sm:block mt-1 text-xs text-slate-500 leading-relaxed">
          Point your camera at a shopkeeper&rsquo;s or friend&rsquo;s QR code (PhonePe, GPay, Paytm, BharatPe, BHIM) or upload a screenshot. Paisa fills in their details automatically.
        </p>
      </div>

      {/* Camera viewport */}
      <div className="relative w-full aspect-square sm:aspect-[4/3] max-h-[55dvh] sm:max-h-[360px] rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`w-full h-full object-cover ${scanning ? 'block' : 'hidden'}`}
        />
        <canvas ref={canvasRef} className="hidden" />

        {scanning ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-2xl border-2 border-blue-400 bg-transparent shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
          </div>
        ) : (
          <div className="px-6 text-center text-white">
            <span className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-blue-700 flex items-center justify-center">
              {camera === 'blocked' ? <CameraOff className="w-7 h-7" /> : <ScanLine className="w-7 h-7" />}
            </span>
            {camera === 'ask' && (
              <>
                <p className="font-display text-base font-semibold">Allow camera to scan</p>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  Used only to read QR codes. No photo or video is saved. Choose
                  &ldquo;Allow while visiting the site&rdquo; so you aren&rsquo;t asked every time.
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="mt-4 px-6 py-2.5 text-sm font-semibold text-slate-900 bg-white rounded-xl"
                >
                  Continue
                </button>
              </>
            )}
            {camera === 'blocked' && (
              <>
                <p className="font-display text-base font-semibold">Camera is blocked</p>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  Tap the icon beside the web address, open Permissions, allow Camera, then reload.
                  You can also upload a QR photo below.
                </p>
              </>
            )}
            {(camera === 'checking' || camera === 'allowed') && (
              <p className="text-sm font-medium">{camera === 'checking' ? 'Starting camera...' : 'Ready to scan'}</p>
            )}
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className={`${scanning || camera === 'allowed' ? 'grid-cols-2' : 'grid-cols-1'} grid sm:flex items-center gap-3`}>
        {!scanning && camera !== 'allowed' ? null : !scanning ? (
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center justify-center gap-2 px-3 sm:px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            Open Camera
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCamera}
            className="inline-flex items-center justify-center gap-2 px-3 sm:px-5 py-2.5 text-sm font-semibold text-slate-900 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <CameraOff className="w-4 h-4" />
            Stop Camera
          </button>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <ImageUp className="w-4 h-4" />
          Upload QR Photo
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>

      {error && (
        <p className="text-xs font-medium text-red-700" role="alert">
          {error}
        </p>
      )}

      {/* Optional paste UPI link or ID */}
      <form onSubmit={handleManualPaste} className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={manualRaw}
          onChange={(e) => setManualRaw(e.target.value)}
          placeholder="Or paste a upi://pay link or UPI ID..."
          className="flex-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          className="px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Load Payee
        </button>
      </form>
    </div>
  );
}
