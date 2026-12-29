import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, StopCircle, RefreshCw } from 'lucide-react';

function waitForNextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

export default function QrScanner({ onScan, disabled = false }) {
  const scannerRef = useRef(null);
  const regionIdRef = useRef(`shramsetu-qr-${Math.random().toString(36).slice(2, 9)}`);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const stopScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore cleanup errors
      }
    }
    setActive(false);
    setStarting(false);
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  const ensureVideoAttributes = () => {
    const container = document.getElementById(regionIdRef.current);
    const video = container?.querySelector('video');
    if (video) {
      video.setAttribute('playsinline', 'true');
      video.setAttribute('muted', 'true');
      video.setAttribute('autoplay', 'true');
      video.muted = true;
      video.playsInline = true;
      video.play?.().catch(() => {});
    }
  };

  const startScanner = async () => {
    if (disabled || active || starting) return;
    setCameraError('');
    setStarting(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera access requires HTTPS (or localhost) and a modern browser. Open this app via HTTPS on your phone.'
      );
      setStarting(false);
      return;
    }

    try {
      // Wait for React to render the visible container BEFORE Html5Qrcode measures it.
      await waitForNextFrame();

      const container = document.getElementById(regionIdRef.current);
      const containerWidth = container?.clientWidth || 300;
      const boxSize = Math.max(180, Math.min(240, Math.floor(containerWidth * 0.72)));

      const instance = new Html5Qrcode(regionIdRef.current);
      scannerRef.current = instance;

      const scanConfig = {
        fps: 10,
        qrbox: { width: boxSize, height: boxSize },
        aspectRatio: 1,
      };

      const onDecoded = async (decodedText) => {
        await stopScanner();
        onScanRef.current?.(decodedText);
      };

      try {
        await instance.start(
          { facingMode: { exact: 'environment' } },
          scanConfig,
          onDecoded,
          () => {}
        );
      } catch {
        // Fallback for browsers/devices without exact environment constraint
        try {
          await instance.start(
            { facingMode: 'environment' },
            scanConfig,
            onDecoded,
            () => {}
          );
        } catch {
          const cameras = await Html5Qrcode.getCameras();
          if (!cameras || cameras.length === 0) {
            throw new Error('No camera was detected on this device.');
          }
          const backCam =
            cameras.find((c) => /back|rear|environment/i.test(c.label)) ||
            cameras[0];
          await instance.start(backCam.id, scanConfig, onDecoded, () => {});
        }
      }

      ensureVideoAttributes();
      setActive(true);
    } catch (err) {
      await stopScanner();
      const msg = String(err?.message || err || '');
      if (
        msg.toLowerCase().includes('permission') ||
        msg.toLowerCase().includes('notallowed') ||
        msg.toLowerCase().includes('denied')
      ) {
        setCameraError(
          'Camera permission was denied. Tap the lock/site-settings icon in your browser address bar, set Camera to Allow, and try again.'
        );
      } else if (
        msg.toLowerCase().includes('notfound') ||
        msg.toLowerCase().includes('no camera')
      ) {
        setCameraError(
          'No camera was detected on this device. Try opening this page on a phone with a camera.'
        );
      } else {
        setCameraError(
          msg ||
            'Could not start camera. Make sure no other app is using it and you are on HTTPS.'
        );
      }
    } finally {
      setStarting(false);
    }
  };

  const showViewport = starting || active;

  return (
    <div className="space-y-3">
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 ${
          showViewport ? 'min-h-[280px] block' : 'hidden'
        }`}
      >
        <div
          id={regionIdRef.current}
          className="shramsetu-qr-region w-full"
        />
        {starting && !active && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 text-xs text-white">
            <RefreshCw className="h-5 w-5 animate-spin text-amber-400" />
            Starting rear camera...
          </div>
        )}
      </div>

      {!showViewport && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            {cameraError ? (
              <CameraOff className="h-6 w-6 text-rose-600" />
            ) : (
              <Camera className="h-6 w-6" />
            )}
          </div>
          <p className="mt-3 text-sm font-medium text-slate-700">
            Point your camera at the Site QR code
          </p>
          <button
            type="button"
            disabled={disabled || starting}
            onClick={startScanner}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            Open Camera Scanner
          </button>
        </div>
      )}

      {showViewport && (
        <button
          type="button"
          onClick={stopScanner}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <StopCircle className="h-4 w-4 text-rose-600" />
          Stop camera
        </button>
      )}

      {cameraError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {cameraError}
        </div>
      )}
    </div>
  );
}
