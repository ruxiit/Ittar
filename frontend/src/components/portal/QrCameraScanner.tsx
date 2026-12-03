'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff, CheckCircle2, RefreshCw, ScanLine, VideoOff } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';

export interface QrScanPayload {
  seanceId?: string;
  token: string;
}

interface QrCameraScannerProps {
  onScanned: (payload: QrScanPayload) => void;
}

interface ScannerInstance {
  stop: () => Promise<void>;
  clear: () => void;
}

const SCANNER_COPY: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    startBtn: string;
    startingBtn: string;
    stopBtn: string;
    rescanBtn: string;
    idleHint: string;
    activeHint: string;
    scannedSuccess: string;
    noCameraError: string;
    permissionDeniedError: string;
    unavailableError: string;
    genericError: string;
  }
> = {
  ar: {
    title: 'ماسح رمز الاستجابة السريعة بالكاميرا',
    subtitle: 'وجّه كاميرا الهاتف نحو رمز QR الخاص بالحصة لتأكيد حضورك فوراً.',
    startBtn: 'تشغيل الكاميرا',
    startingBtn: 'جاري تشغيل الكاميرا...',
    stopBtn: 'إيقاف الكاميرا',
    rescanBtn: 'مسح رمز آخر',
    idleHint: 'اضغط على زر تشغيل الكاميرا أو استخدم الإدخال اليدوي للرمز أدناه.',
    activeHint: 'الكاميرا نشطة — ضع رمز QR داخل الإطار.',
    scannedSuccess: 'تم التقاط رمز QR بنجاح وإرساله للتحقق.',
    noCameraError: 'لم يتم العثور على كاميرا متصلة بهذا الجهاز. يمكنك إدخال الرمز يدوياً أدناه.',
    permissionDeniedError: 'تم رفض إذن الوصول إلى الكاميرا. يرجى السماح للكاميرا أو استخدام الإدخال اليدوي.',
    unavailableError: 'الوصول إلى الكاميرا غير مدعوم في هذا المتصفح أو يتطلب اتصالاً آمناً (HTTPS).',
    genericError: 'تعذّر تشغيل الماسح الضوئي. يمكنك لصق الرمز يدوياً في النموذج.',
  },
  fr: {
    title: 'Scanner QR par caméra mobile',
    subtitle: 'Pointez la caméra vers le QR dynamique projeté en salle pour valider votre présence.',
    startBtn: 'Démarrer la caméra',
    startingBtn: 'Activation...',
    stopBtn: 'Arrêter la caméra',
    rescanBtn: 'Scanner un autre QR',
    idleHint: 'Cliquez sur Démarrer la caméra ou utilisez la saisie directe du jeton ci-dessous.',
    activeHint: 'Caméra active — placez le QR code dans le cadre.',
    scannedSuccess: 'QR code détecté et transmis pour validation.',
    noCameraError: 'Aucune caméra détectée sur cet appareil. Utilisez le formulaire de saisie manuelle ci-dessous.',
    permissionDeniedError: "Accès à la caméra refusé. Autorisez la caméra ou saisissez le jeton manuellement.",
    unavailableError: "L'API caméra n'est pas disponible dans ce contexte (HTTPS requis hors localhost).",
    genericError: 'Impossible de démarrer le scanner caméra. Utilisez la saisie manuelle du jeton.',
  },
  en: {
    title: 'Mobile Camera QR Scanner',
    subtitle: 'Point your device camera at the classroom QR code to check in immediately.',
    startBtn: 'Start Camera',
    startingBtn: 'Starting camera...',
    stopBtn: 'Stop Camera',
    rescanBtn: 'Scan Another QR',
    idleHint: 'Click Start Camera or paste the token in the direct check-in form below.',
    activeHint: 'Camera active — align the QR code inside the frame.',
    scannedSuccess: 'QR code captured and submitted for verification.',
    noCameraError: 'No camera detected on this device. You can use the manual token form below.',
    permissionDeniedError: 'Camera permission was denied. Allow camera access or use manual entry below.',
    unavailableError: 'Camera access is unavailable in this browser context (HTTPS required outside localhost).',
    genericError: 'Unable to start camera scanner. Please paste the token manually below.',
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

export function QrCameraScanner({ onScanned }: QrCameraScannerProps) {
  const { lang } = useLanguage();
  const copy = SCANNER_COPY[lang];

  const reactId = useId();
  const regionId = `ittar-qr-reader-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastScannedOk, setLastScannedOk] = useState(false);

  const scannerRef = useRef<ScannerInstance | null>(null);
  const mountedRef = useRef(true);
  const onScannedRef = useRef(onScanned);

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
              // Ignore clear errors after unmount
            }
          })
          .catch(() => {
            // Ignore stop errors if scanner was already stopped
          });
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
        // Ignore stop errors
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

      // Clean up any leftover instance before starting a fresh one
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
          qrbox: { width: 220, height: 220 },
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
                // Ignore clear errors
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
          // Per-frame decode misses are expected during scanning; ignore quietly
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

  return (
    <div className="rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
              <ScanLine className="h-4 w-4" />
            </span>
            <h4 className="text-sm font-semibold text-[#1D1D1F]">{copy.title}</h4>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">{copy.subtitle}</p>
        </div>

        <div className="shrink-0">
          {scanning ? (
            <button
              type="button"
              onClick={() => void stopScanner()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] px-3 py-2 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white"
            >
              <CameraOff className="h-3.5 w-3.5" />
              <span>{copy.stopBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startScanner()}
              disabled={starting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00752E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {starting ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
              <span>
                {starting ? copy.startingBtn : lastScannedOk ? copy.rescanBtn : copy.startBtn}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Camera viewport container — always mounted so Html5Qrcode can attach by ID */}
      <div className="mt-3 overflow-hidden rounded-xl border border-[#E5E5EA] bg-[#F5F5F7]">
        <div
          id={regionId}
          className={scanning ? 'min-h-[240px] w-full bg-black/95' : 'hidden'}
        />

        {!scanning && (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center">
            {errorMsg ? (
              <>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D97706]">
                  <VideoOff className="h-5 w-5" />
                </span>
                <p className="max-w-sm text-xs font-medium leading-relaxed text-[#D97706]">
                  {errorMsg}
                </p>
              </>
            ) : lastScannedOk ? (
              <>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF6EE] text-[#00752E]">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <p className="max-w-sm text-xs font-medium leading-relaxed text-[#00752E]">
                  {copy.scannedSuccess}
                </p>
              </>
            ) : (
              <>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#FFFFFF] text-[#6E6E73]">
                  <Camera className="h-5 w-5" />
                </span>
                <p className="max-w-sm text-xs leading-relaxed text-[#6E6E73]">{copy.idleHint}</p>
              </>
            )}
          </div>
        )}

        {scanning && (
          <div className="border-t border-[#E5E5EA] bg-[#EAF6EE] px-3 py-2 text-center text-[11px] font-medium text-[#00752E]">
            {copy.activeHint}
          </div>
        )}
      </div>
    </div>
  );
}
