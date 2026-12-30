/**
 * Motor de Alertas Mobile para Garçons (Som Web Audio API + Vibração + Notificação PWA + Screen Wake Lock).
 * Projetado para funcionar offline/4G sem depender de arquivos MP3 externos.
 */

export type WaiterAlertKind = 'chamar_garcom' | 'pedir_conta' | 'pedido_qr' | 'pronto';

export interface WaiterAlertPrefs {
  somAtivo: boolean;
  vibracaoAtiva: boolean;
  repetirEnquantoPendente: boolean;
  manterTelaAtiva: boolean;
}

const STORAGE_KEY = 'cp_waiter_alerts_v1';

const DEFAULT_PREFS: WaiterAlertPrefs = {
  somAtivo: true,
  vibracaoAtiva: true,
  repetirEnquantoPendente: true,
  manterTelaAtiva: true,
};

export function loadWaiterAlertPrefs(): WaiterAlertPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      somAtivo: parsed.somAtivo !== undefined ? Boolean(parsed.somAtivo) : true,
      vibracaoAtiva: parsed.vibracaoAtiva !== undefined ? Boolean(parsed.vibracaoAtiva) : true,
      repetirEnquantoPendente:
        parsed.repetirEnquantoPendente !== undefined ? Boolean(parsed.repetirEnquantoPendente) : true,
      manterTelaAtiva: parsed.manterTelaAtiva !== undefined ? Boolean(parsed.manterTelaAtiva) : true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveWaiterAlertPrefs(prefs: WaiterAlertPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export async function unlockWaiterAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    // Emite pulso inaudível de 1ms para desbloquear definitivamente o canal de áudio no iOS/Android
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function isAudioContextUnlocked(): boolean {
  return Boolean(sharedAudioCtx && sharedAudioCtx.state === 'running');
}

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function vibrateWaiterPhone(kind: WaiterAlertKind): boolean {
  if (!isVibrationSupported()) return false;
  try {
    const pattern =
      kind === 'chamar_garcom' || kind === 'pedido_qr'
        ? [420, 140, 420, 140, 620]
        : kind === 'pedir_conta'
        ? [320, 120, 320, 120, 380]
        : [240, 100, 280];
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

function scheduleTone(
  ctx: AudioContext,
  freqHz: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.28,
  waveType: OscillatorType = 'triangle'
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = waveType;
  osc.frequency.setValueAtTime(freqHz, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Toca campainha de salão clara e audível usando síntese Web Audio (sem arquivos externos).
 */
export async function playWaiterAlertSound(kind: WaiterAlertKind): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (kind === 'chamar_garcom' || kind === 'pedido_qr') {
      // Campainha dupla estilo pager de restaurante (A5 -> C#6 -> E6, duas vezes)
      scheduleTone(ctx, 880, 0.0, 0.18, 0.34, 'triangle');
      scheduleTone(ctx, 1108.73, 0.14, 0.18, 0.34, 'triangle');
      scheduleTone(ctx, 1318.51, 0.28, 0.34, 0.38, 'sine');

      scheduleTone(ctx, 880, 0.72, 0.18, 0.34, 'triangle');
      scheduleTone(ctx, 1108.73, 0.86, 0.18, 0.34, 'triangle');
      scheduleTone(ctx, 1318.51, 1.0, 0.42, 0.4, 'sine');
    } else if (kind === 'pedir_conta') {
      // Campainha de solicitação de conta (G5 -> C6 -> G6)
      scheduleTone(ctx, 783.99, 0.0, 0.2, 0.32, 'triangle');
      scheduleTone(ctx, 1046.5, 0.18, 0.22, 0.34, 'triangle');
      scheduleTone(ctx, 1567.98, 0.38, 0.42, 0.36, 'sine');
    } else {
      // Campainha de pedido pronto na cozinha/bar (E5 -> B5)
      scheduleTone(ctx, 659.25, 0.0, 0.18, 0.28, 'sine');
      scheduleTone(ctx, 987.77, 0.17, 0.35, 0.32, 'sine');
    }
  } catch {
    // Caso o navegador ainda aguarde interação do usuário
  }
}

export async function requestWaiterNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showWaiterSystemNotification(
  title: string,
  body: string,
  tag: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag,
    renotify: true,
    vibrate: [420, 140, 420, 140, 620],
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // Ignorar caso bloqueado pelo SO
  }
}

export async function triggerFullWaiterAlert(
  kind: WaiterAlertKind,
  title: string,
  body: string,
  prefs: WaiterAlertPrefs,
  tag = `waiter-${kind}-${Date.now()}`
): Promise<void> {
  if (prefs.vibracaoAtiva) {
    vibrateWaiterPhone(kind);
  }
  if (prefs.somAtivo) {
    await playWaiterAlertSound(kind);
  }
  await showWaiterSystemNotification(title, body, tag);
}
