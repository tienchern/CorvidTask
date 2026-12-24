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

export function playTaskBell(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const triggerBell = () => {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.24, now);
      master.connect(ctx.destination);

      // Brass/shrine bell inharmonic partials (A5 fundamental)
      const fundamental = 880;
      const partials: Array<{ ratio: number; gain: number; decay: number }> = [
        { ratio: 0.5, gain: 0.08, decay: 2.0 },
        { ratio: 1.0, gain: 0.5, decay: 2.2 },
        { ratio: 1.004, gain: 0.18, decay: 2.0 },
        { ratio: 2.0, gain: 0.28, decay: 1.35 },
        { ratio: 2.756, gain: 0.16, decay: 0.72 },
        { ratio: 3.0, gain: 0.09, decay: 0.52 },
        { ratio: 4.07, gain: 0.08, decay: 0.3 },
        { ratio: 5.4, gain: 0.045, decay: 0.14 },
      ];

      let maxStop = now + 2.3;
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(fundamental * p.ratio, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(p.gain, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        const stopAt = now + p.decay + 0.05;
        osc.stop(stopAt);
        if (stopAt > maxStop) maxStop = stopAt;
      }

      // Short metallic striker/clapper transient
      const burstLength = Math.floor(ctx.sampleRate * 0.025);
      const noiseBuffer = ctx.createBuffer(1, burstLength, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < burstLength; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / burstLength);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(3800, now);
      filter.Q.setValueAtTime(3.0, now);

      const strikeGain = ctx.createGain();
      strikeGain.gain.setValueAtTime(0.14, now);
      strikeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

      noise.connect(filter);
      filter.connect(strikeGain);
      strikeGain.connect(master);
      noise.start(now);
      noise.stop(now + 0.03);

      // Disconnect master after ring finishes
      window.setTimeout(() => {
        try {
          master.disconnect();
        } catch {
          // Ignore already disconnected node
        }
      }, Math.ceil((maxStop - now + 0.1) * 1000));
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(triggerBell).catch(() => {});
    } else {
      triggerBell();
    }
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
