import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, Hash, QrCode, Upload, X, AlertCircle } from 'lucide-react';
import { formatComandaNumber, parseComandaNumericCode } from '../lib/cpf';

interface QrComandaScannerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onDetected: (numero: number, rawCode: string) => void;
}

function playScanBeep() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([60]);
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => ctx.close().catch(() => {}), 250);
  } catch {
    // Ignora bloqueio de áudio do navegador
  }
}

export function QrComandaScannerModal({
  open,
  title = 'Escanear QR Code da Comanda',
  subtitle = 'Aponte a câmera para o cartão da Comanda Individual ou digite o número abaixo',
  onClose,
  onDetected,
}: QrComandaScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [manualNumber, setManualNumber] = useState('');
  const [scanError, setScanError] = useState('');

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    setCameraError('');
    setScanError('');
    setCameraReady(false);
    setManualNumber('');

    const stopCamera = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    const tick = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const qr = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (qr && qr.data) {
              const parsed = parseComandaNumericCode(qr.data);
              if (parsed) {
                cancelled = true;
                stopCamera();
                playScanBeep();
                onDetected(parsed, qr.data);
                return;
              } else {
                setScanError(`QR lido ("${qr.data.slice(0, 30)}"), mas não é um cartão numérico de comanda.`);
              }
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraError('Câmera direta indisponível neste navegador. Use a foto do QR ou digite o número.');
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 640 },
            height: { ideal: 640 },
          },
          audio: false,
        });
        if (cancelled) {
          stopCamera();
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
          rafId = requestAnimationFrame(tick);
        }
      } catch {
        if (!cancelled) {
          setCameraError('Permissão de câmera não concedida ou dispositivo sem câmera. Você pode capturar uma foto do QR ou digitar o número.');
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, onDetected]);

  if (!open) return null;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qr = jsQR(imageData.data, imageData.width, imageData.height);
      if (qr && qr.data) {
        const parsed = parseComandaNumericCode(qr.data);
        if (parsed) {
          playScanBeep();
          onDetected(parsed, qr.data);
          return;
        }
      }
      setScanError('Não foi possível identificar um QR Code de comanda válido na imagem.');
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setScanError('Falha ao processar imagem.');
    };
    img.src = objectUrl;
  };

  const handleManualConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseComandaNumericCode(manualNumber);
    if (!parsed) {
      setScanError('Informe um número válido de comanda (ex: 101).');
      return;
    }
    playScanBeep();
    onDetected(parsed, String(parsed));
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-[#16191D]">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-400">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{title}</h3>
              <p className="text-[11px] text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-stone-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Área da Câmera ao Vivo */}
          <div className="relative aspect-square max-h-64 w-full overflow-hidden rounded-2xl bg-slate-950">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Moldura de Mira do QR */}
            {cameraReady && !cameraError && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]" />
                <span className="mt-3 rounded-full bg-black/70 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  Câmera ativa — aponte para o QR da Comanda
                </span>
              </div>
            )}

            {!cameraReady && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
                <Camera className="h-7 w-7 animate-pulse text-brand-400" />
                <span>Iniciando câmera...</span>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center">
                <AlertCircle className="h-8 w-8 text-amber-400" />
                <p className="text-xs text-slate-200">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/25"
                >
                  <Upload className="h-4 w-4" />
                  Capturar / Enviar Foto do QR Code
                </button>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleImageFile}
            className="hidden"
          />

          {!cameraError && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
              >
                <Upload className="h-3.5 w-3.5" />
                Ou ler QR Code a partir de uma foto
              </button>
            </div>
          )}

          {scanError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
              {scanError}
            </div>
          )}

          {/* Digitação rápida do número da Comanda */}
          <form onSubmit={handleManualConfirm} className="border-t border-stone-200 pt-3.5 dark:border-slate-800">
            <label className="cp-label">Ou digite o Número da Comanda Individual</label>
            <div className="mt-1 flex gap-2">
              <div className="relative flex-1">
                <Hash className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={manualNumber}
                  onChange={(e) => setManualNumber(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Ex: 101"
                  className="cp-input pl-9 text-base font-extrabold"
                />
              </div>
              <button type="submit" className="cp-btn-primary shrink-0 px-4">
                Confirmar {manualNumber ? `#${formatComandaNumber(Number(manualNumber))}` : 'Nº'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
