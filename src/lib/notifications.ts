let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockBellAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function playBellChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  } catch {
    // Ignore autoplay restrictions
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission(): NotificationPermission | "unsupported" {
  if (!isNotificationSupported()) return "unsupported";
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!isNotificationSupported()) return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showLoomNotification(payload: {
  title: string;
  body: string;
  tag?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isNotificationSupported()) {
    return { ok: false, error: "Browser Notification API is not supported." };
  }
  if (Notification.permission !== "granted") {
    return {
      ok: false,
      error: `Notification permission is "${Notification.permission}".`,
    };
  }

  const tag = payload.tag ?? `wishboard-loom-${Date.now()}`;

  // Try direct Notification constructor first (instant & reliable on desktop browsers).
  try {
    const note = new Notification(payload.title, {
      body: payload.body,
      tag,
    });
    note.onclick = () => {
      window.focus();
      note.close();
    };
    return { ok: true };
  } catch {
    // Mobile PWAs (Android Chrome / iOS Safari) forbid direct constructor and require Service Worker.
  }

  try {
    if ("serviceWorker" in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && "showNotification" in reg) {
        const swOptions: NotificationOptions & {
          renotify?: boolean;
          vibrate?: number[];
        } = {
          body: payload.body,
          tag,
          renotify: true,
          vibrate: [180, 90, 180],
        };
        await reg.showNotification(payload.title, swOptions);
        return { ok: true };
      }
    }
    return { ok: false, error: "Service Worker not active for notifications." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to show notification.",
    };
  }
}
