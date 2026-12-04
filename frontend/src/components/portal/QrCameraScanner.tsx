'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff, CheckCircle2, ImageUp, RefreshCw, VideoOff } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';

export interface QrScanPayload {
  seanceId?: string;
  token: string;
}

interface QrCameraScannerProps {
  onScanned: (payload: QrScanPayload) => void;
  busy?: boolean;
}

interface ScannerInstance {
  stop: () => Promise<void>;
  clear: () => void;
}

const SCANNER_COPY: Record<
  Lang,
  {
    startBtn: string;
    startingBtn: string;
    stopBtn: string;
    rescanBtn: string;
    instruction: string;
    activeHint: string;
    scannedSuccess: string;
    uploadFallback: string;
    noCameraError: string;
    permissionDeniedError: string;
    unavailableError: string;
    genericError: string;
    imageDecodeError: string;
  }
> = {
  ar: {
    startBtn: 'تشغيل الكاميرا للمسح',
    startingBtn: 'جاري تشغيل الكاميرا...',
    stopBtn: 'إيقاف الكاميرا',
    rescanBtn: 'مسح رمز آخر',
    instruction:
      'وجّه كاميرا هاتفك نحو رمز QR المعروض على شاشة الأستاذ لتسجيل حضورك في الحصة تلقائياً.',
    activeHint: 'الكاميرا نشطة — ضع رمز QR داخل إطار إطار',
    scannedSuccess: 'تم التقاط الرمز بنجاح وجاري التحقق من حضورك.',
    uploadFallback: 'أو امسح من صورة محفوظة',
    noCameraError: 'لم يتم العثور على كاميرا. يمكنك مسح صورة QR أو استخدام الخيار البديل بالأسفل.',
    permissionDeniedError: 'تم رفض إذن الكاميرا. اسمح بالوصول أو استخدم المسح من صورة.',
    unavailableError: 'الكاميرا تتطلب اتصالاً آمناً (HTTPS) أو localhost. يمكنك مسح صورة QR بدلاً من ذلك.',
    genericError: 'تعذّر تشغيل الكاميرا. يمكنك مسح صورة QR بدلاً من ذلك.',
    imageDecodeError: 'تعذّر قراءة رمز QR من هذه الصورة.',
  },
  fr: {
    startBtn: 'Activer la caméra',
    startingBtn: 'Activation...',
    stopBtn: 'Arrêter la caméra',
    rescanBtn: 'Scanner un autre QR',
    instruction:
      "Pointez votre caméra vers le QR Code affiché sur l'écran de l'enseignant pour valider votre présence.",
    activeHint: 'Caméra active — alignez le QR dans le cadre Ittar',
    scannedSuccess: 'QR Code capturé, validation de votre présence en cours.',
    uploadFallback: 'Ou scanner depuis une image',
    noCameraError: 'Aucune caméra détectée. Vous pouvez importer une image QR ci-dessous.',
    permissionDeniedError: "Accès caméra refusé. Autorisez l'accès ou importez une image QR.",
    unavailableError: 'La caméra requiert HTTPS hors localhost. Utilisez une image QR ci-dessous.',
    genericError: 'Impossible de démarrer la caméra. Essayez depuis une image QR.',
    imageDecodeError: 'Aucun QR Code valide détecté dans cette image.',
  },
  en: {
    startBtn: 'Start Camera Scan',
    startingBtn: 'Starting camera...',
    stopBtn: 'Stop Camera',
    rescanBtn: 'Scan Another QR',
    instruction:
      "Point your camera at the QR Code displayed on your instructor's screen to check in to the session.",
    activeHint: 'Camera active — align the QR inside the Ittar frame',
    scannedSuccess: 'QR Code captured and sent for verification.',
    uploadFallback: 'Or scan from an image',
    noCameraError: 'No camera found on this device. Try scanning from an image below.',
    permissionDeniedError: 'Camera permission denied. Allow access or scan from an image.',
    unavailableError: 'Camera access requires HTTPS outside localhost. Use image scan below.',
    genericError: 'Could not start camera. Try scanning from an image below.',
    imageDecodeError: 'Could not detect a valid QR code in this image.',
  },
};

function parseQrText(rawText: string): QrScanPayload {
  const trimmed = rawText.trim();
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      if (typeof record.token === 'string' && record.token.trim().length > 0) {
        const seanceId =
          typeof record.seanceId === 'string' && record.seanceId.trim().length > 0
            ? record.seanceId.trim()
            : undefined;
        return seanceId ? { seanceId, token: record.token.trim() } : { token: record.token.trim() };
      }
    }
  } catch {
    // Not JSON — fall back to raw token string
  }
  return { token: trimmed };
}

/**
 * Corner viewfinder overlay derived directly from Ittar's Option 03 geometric frame mark
 * (two primary #00752E rounded L-brackets + subtle balancing guides).
 */
function IttarViewfinderOverlay({ active }: { active: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-3"
    >
      <div className="relative h-full w-full">
        {/* Primary Top-Right Ittar Bracket (#00752E) */}
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="absolute top-0 right-0 h-9 w-9 drop-shadow-xs"
        >
          <path
            d="M6 6H24C27.3137 6 30 8.68629 30 12V30"
            stroke="#00752E"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Primary Bottom-Left Ittar Bracket (#00752E) */}
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="absolute bottom-0 left-0 h-9 w-9 drop-shadow-xs"
        >
          <path
            d="M6 6V24C6 27.3137 8.68629 30 12 30H30"
            stroke="#00752E"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Subtle Top-Left & Bottom-Right Guide Corners */}
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="absolute top-0 left-0 h-8 w-8 opacity-40"
        >
          <path
            d="M6 24V12C6 8.68629 8.68629 6 12 6H24"
            stroke="#00752E"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="absolute bottom-0 right-0 h-8 w-8 opacity-40"
        >
          <path
            d="M30 12V24C30 27.3137 27.3137 30 24 30H12"
            stroke="#00752E"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Subtle crimson student focal indicator when active */}
        {active && (
          <span className="absolute top-1/2 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#DC220B]/80 ring-4 ring-[#DC220B]/20 animate-pulse" />
        )}
      </div>
    </div>
  );
}

export function QrCameraScanner({ onScanned, busy = false }: QrCameraScannerProps) {
  const { lang } = useLanguage();
  const copy = SCANNER_COPY[lang];

  const reactId = useId();
  const regionId = `ittar-qr-reader-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fileRegionId = `ittar-qr-file-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastScannedOk, setLastScannedOk] = useState(false);

  const scannerRef = useRef<ScannerInstance | null>(null);
  const mountedRef = useRef(true);
  const onScannedRef = useRef(onScanned);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    onScannedRef.current = onScanned;
  }, [onScanned]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const active = scannerRef.current;
      if (active) {
        scannerRef.current = null;
        active
          .stop()
          .then(() => {
            try {
              active.clear();
            } catch {
              // ignore
            }
          })
          .catch(() => {});
      }
    };
  }, []);

  async function stopScanner() {
    const active = scannerRef.current;
    scannerRef.current = null;
    if (active) {
      try {
        await active.stop();
        active.clear();
      } catch {
        // ignore
      }
    }
    if (mountedRef.current) {
      setScanning(false);
      setStarting(false);
    }
  }

  async function startScanner() {
    if (starting || scanning) return;
    setErrorMsg(null);
    setLastScannedOk(false);

    if (
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setErrorMsg(copy.unavailableError);
      return;
    }

    setStarting(true);

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      if (!mountedRef.current) return;

      const cameras = await Html5Qrcode.getCameras();
      if (!mountedRef.current) return;

      if (!cameras || cameras.length === 0) {
        setErrorMsg(copy.noCameraError);
        setStarting(false);
        return;
      }

      if (scannerRef.current) {
        await scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }

      const preferredCamera =
        cameras.find((cam) => /back|rear|environment|arrière|خلفية/i.test(cam.label)) ?? cameras[0];

      const instance = new Html5Qrcode(regionId, false);
      scannerRef.current = instance;

      let alreadyHandled = false;

      await instance.start(
        preferredCamera.id,
        {
          fps: 10,
          qrbox: { width: 210, height: 210 },
          aspectRatio: 1,
        },
        (decodedText: string) => {
          if (alreadyHandled) return;
          alreadyHandled = true;

          const payload = parseQrText(decodedText);
          scannerRef.current = null;

          instance
            .stop()
            .then(() => {
              try {
                instance.clear();
              } catch {
                // ignore
              }
            })
            .catch(() => {})
            .finally(() => {
              if (mountedRef.current) {
                setScanning(false);
                setStarting(false);
                setLastScannedOk(true);
              }
            });

          onScannedRef.current(payload);
        },
        () => {
          // ignore per-frame decode misses
        }
      );

      if (!mountedRef.current) {
        instance.stop().catch(() => {});
        scannerRef.current = null;
        return;
      }

      setScanning(true);
      setStarting(false);
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      scannerRef.current = null;
      setScanning(false);
      setStarting(false);

      const message = err instanceof Error ? err.message : String(err ?? '');
      if (/NotAllowedError|Permission|denied/i.test(message)) {
        setErrorMsg(copy.permissionDeniedError);
      } else if (/NotFoundError|Requested device not found|no camera/i.test(message)) {
        setErrorMsg(copy.noCameraError);
      } else {
        setErrorMsg(copy.genericError);
      }
    }
  }

  async function handleFileScan(file: File | null) {
    if (!file) return;
    setErrorMsg(null);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const fileScanner = new Html5Qrcode(fileRegionId, false);
      const decodedText = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // ignore
      }
      const payload = parseQrText(decodedText);
      setLastScannedOk(true);
      onScannedRef.current(payload);
    } catch {
      setErrorMsg(copy.imageDecodeError);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  return (
    <div className="flex flex-col items-center">
      {/* Hidden mount node for image-file QR decoding fallback */}
      <div id={fileRegionId} className="hidden" />

      {/* Centered Ittar-Framed Scanner Box */}
      <div className="relative aspect-square w-full max-w-[290px] overflow-hidden rounded-[28px] border border-[#E5E5EA] bg-[#FFFFFF] p-3 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
        <IttarViewfinderOverlay active={scanning} />

        <div className="relative h-full w-full overflow-hidden rounded-[20px] bg-[#F5F5F7]">
          <div
            id={regionId}
            className={scanning ? 'h-full w-full bg-black/95 [&_video]:h-full [&_video]:w-full [&_video]:object-cover' : 'hidden'}
          />

          {!scanning && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-5 text-center">
              {errorMsg ? (
                <>
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
                    <VideoOff className="h-5 w-5" />
                  </span>
                  <p className="text-xs font-medium leading-relaxed text-[#92400E]">{errorMsg}</p>
                </>
              ) : lastScannedOk ? (
                <>
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E]">
                    <CheckCircle2 className="h-6 w-6" />
                  </span>
                  <p className="text-xs font-semibold leading-relaxed text-[#00752E]">
                    {copy.scannedSuccess}
                  </p>
                </>
              ) : (
                <>
                  {/* Ittar focal dot mark */}
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] shadow-2xs">
                    <span className="h-3.5 w-3.5 rounded-full bg-[#DC220B]" />
                  </span>
                  <button
                    type="button"
                    onClick={() => void startScanner()}
                    disabled={starting || busy}
                    className="inline-flex items-center gap-2 rounded-full bg-[#00752E] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#005C24] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                  >
                    {starting ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    <span>{starting ? copy.startingBtn : copy.startBtn}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Controls while scanning or after scan/error */}
      {(scanning || errorMsg || lastScannedOk) && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {scanning ? (
            <button
              type="button"
              onClick={() => void stopScanner()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DC220B]/25 bg-[#FDECEB] px-4 py-1.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white cursor-pointer"
            >
              <CameraOff className="h-3.5 w-3.5" />
              <span>{copy.stopBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startScanner()}
              disabled={starting || busy}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{lastScannedOk ? copy.rescanBtn : copy.startBtn}</span>
            </button>
          )}
        </div>
      )}

      {/* Subtle Apple-style secondary instruction line under scanner */}
      <p className="mt-3.5 max-w-[300px] text-center text-xs leading-relaxed text-[#6E6E73]">
        {scanning ? copy.activeHint : copy.instruction}
      </p>

      {/* Discreet QR-image fallback for HTTP local testing */}
      <div className="mt-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleFileScan(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73] underline-offset-4 hover:text-[#00752E] hover:underline cursor-pointer"
        >
          <ImageUp className="h-3 w-3" />
          <span>{copy.uploadFallback}</span>
        </button>
      </div>
    </div>
  );
}
