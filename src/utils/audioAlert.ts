const VOICE_PREF_KEY = 'arbar_voice_alerts_v1';

let lastSpokenKey = '';
let lastSpokenAt = 0;

export function getVoiceAlertsEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem(VOICE_PREF_KEY);
    if (saved !== null) return saved !== 'false';
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setVoiceAlertsEnabled(enabled: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VOICE_PREF_KEY, String(enabled));
      if (!enabled && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  } catch {
    // ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    return AudioCtx ? new AudioCtx() : null;
  } catch {
    return null;
  }
}

function pickArgentineVoice(): SpeechSynthesisVoice | null {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    return (
      voices.find((v) => v.lang.toLowerCase() === 'es-ar' || v.lang.toLowerCase() === 'es_ar') ??
      voices.find((v) => v.name.toLowerCase().includes('argentin')) ??
      voices.find((v) => v.lang.toLowerCase().includes('es-uy')) ??
      voices.find((v) => v.lang.toLowerCase().includes('es-419')) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('es')) ??
      null
    );
  } catch {
    return null;
  }
}

function playToneSequence(
  notes: { freq: number; offset: number; duration: number; type?: OscillatorType; gain?: number }[]
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type ?? 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.offset);

      const peak = n.gain ?? 0.2;
      gain.gain.setValueAtTime(0.001, now + n.offset);
      gain.gain.linearRampToValueAtTime(peak, now + n.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.offset + n.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.offset);
      osc.stop(now + n.offset + n.duration + 0.02);
    }
  } catch {
    // Web Audio may be blocked before first user gesture
  }
}

function speakEsAr(text: string, opts?: { rate?: number; pitch?: number; dedupeKey?: string; force?: boolean }): void {
  if (!opts?.force && !getVoiceAlertsEnabled()) return;

  const now = Date.now();
  const key = (opts?.dedupeKey ?? text).trim().toLowerCase();
  if (!opts?.force && key === lastSpokenKey && now - lastSpokenAt < 7000) {
    return;
  }
  lastSpokenKey = key;
  lastSpokenAt = now;

  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-AR';
      utter.rate = opts?.rate ?? 1.07;
      utter.pitch = opts?.pitch ?? 1.04;
      utter.volume = 1.0;

      const voice = pickArgentineVoice();
      if (voice) {
        utter.voice = voice;
      }

      window.speechSynthesis.speak(utter);
    }
  } catch {
    // Speech synthesis unavailable in headless environments
  }
}

/**
 * Alerta hablada con tono argentino para cada advertencia al usuario.
 */
export function speakArgentineWarning(
  warningText: string,
  options?: {
    tone?: 'warning' | 'urgent' | 'info';
    dedupeKey?: string;
    force?: boolean;
  }
): void {
  if (!options?.force && !getVoiceAlertsEnabled()) return;

  const tone = options?.tone ?? 'warning';
  if (tone === 'urgent') {
    playToneSequence([
      { freq: 880, offset: 0, duration: 0.14, type: 'sawtooth', gain: 0.16 },
      { freq: 660, offset: 0.17, duration: 0.16, type: 'sawtooth', gain: 0.16 },
      { freq: 880, offset: 0.36, duration: 0.18, type: 'sawtooth', gain: 0.18 },
    ]);
  } else if (tone === 'info') {
    playToneSequence([
      { freq: 587.33, offset: 0, duration: 0.12, type: 'sine', gain: 0.16 },
      { freq: 783.99, offset: 0.13, duration: 0.16, type: 'sine', gain: 0.16 },
    ]);
  } else {
    playToneSequence([
      { freq: 740, offset: 0, duration: 0.13, type: 'triangle', gain: 0.18 },
      { freq: 554.37, offset: 0.16, duration: 0.2, type: 'triangle', gain: 0.16 },
    ]);
  }

  speakEsAr(warningText, {
    rate: 1.06,
    pitch: 1.02,
    dedupeKey: options?.dedupeKey ?? warningText,
    force: options?.force,
  });
}

/**
 * Alerta hablada enérgica para la vuelta más rentable detectada en el popup.
 */
export function speakArgentineBestRound(params: {
  profitArs: number;
  spreadPct: number;
  kindLabel: string;
  force?: boolean;
}): void {
  if (!params.force && !getVoiceAlertsEnabled()) return;

  playToneSequence([
    { freq: 659.25, offset: 0, duration: 0.12, type: 'triangle', gain: 0.2 },
    { freq: 880, offset: 0.13, duration: 0.14, type: 'triangle', gain: 0.22 },
    { freq: 1174.66, offset: 0.28, duration: 0.24, type: 'triangle', gain: 0.24 },
  ]);

  const safeProfit = Math.max(0, Math.round(params.profitArs));
  const profitText = safeProfit.toLocaleString('es-AR');
  const spreadText = params.spreadPct.toFixed(2).replace('.', ' coma ');
  const message = `¡Che, atención! Salió la vuelta más rentable ahora en ${params.kindLabel}. Te deja ${profitText} pesos limpios, con ${spreadText} por ciento neto. ¡Aprovechala antes de que cambie el precio!`;

  speakEsAr(message, {
    rate: 1.09,
    pitch: 1.08,
    dedupeKey: `best-round-${Math.round(safeProfit / 500)}-${params.kindLabel}`,
    force: params.force,
  });
}

export function triggerExtremeSoundAndVoice(voiceText: string): void {
  if (!getVoiceAlertsEnabled()) return;

  const ctx = getAudioContext();
  if (ctx) {
    try {
      const now = ctx.currentTime;
      [0, 0.28, 0.56].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now + offset);
        osc.frequency.exponentialRampToValueAtTime(1480, now + offset + 0.12);
        osc.frequency.exponentialRampToValueAtTime(760, now + offset + 0.24);
        gain.gain.setValueAtTime(0.32, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.25);
      });
    } catch {
      // ignore
    }
  }

  speakEsAr(voiceText, { rate: 1.1, pitch: 1.06, force: true });
}

export function triggerGoalCelebrationAudio(profitArs: number): void {
  const safeProfit = Math.max(0, Math.round(profitArs));

  const ctx = getAudioContext();
  if (ctx) {
    try {
      const now = ctx.currentTime;

      // 1) Referee double-whistle (high sine trill)
      const whistleTimes = [
        { start: 0, dur: 0.14 },
        { start: 0.18, dur: 0.22 },
      ];
      for (const w of whistleTimes) {
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(2850, now + w.start);
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(36, now + w.start);
        lfoGain.gain.setValueAtTime(110, now + w.start);

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        gain.gain.setValueAtTime(0.001, now + w.start);
        gain.gain.linearRampToValueAtTime(0.18, now + w.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + w.start + w.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + w.start);
        lfo.start(now + w.start);
        osc.stop(now + w.start + w.dur + 0.02);
        lfo.stop(now + w.start + w.dur + 0.02);
      }

      // 2) Stadium crowd roar (bandpass-filtered noise swell)
      const crowdDur = 2.1;
      const sampleRate = ctx.sampleRate;
      const bufferSize = Math.floor(sampleRate * crowdDur);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, sampleRate);
      const channelData = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * white) / 1.04;
        channelData[i] = lastOut * 2.8;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(650, now + 0.25);
      bandpass.frequency.linearRampToValueAtTime(1250, now + 0.9);
      bandpass.frequency.linearRampToValueAtTime(750, now + 2.2);
      bandpass.Q.setValueAtTime(0.9, now + 0.25);

      const crowdGain = ctx.createGain();
      crowdGain.gain.setValueAtTime(0.001, now + 0.2);
      crowdGain.gain.linearRampToValueAtTime(0.24, now + 0.65);
      crowdGain.gain.setValueAtTime(0.22, now + 1.4);
      crowdGain.gain.exponentialRampToValueAtTime(0.001, now + 2.3);

      noise.connect(bandpass);
      bandpass.connect(crowdGain);
      crowdGain.connect(ctx.destination);
      noise.start(now + 0.2);
      noise.stop(now + 2.35);

      // 3) Triumphant brassy stadium fanfare chord (C5 -> E5 -> G5 -> C6)
      const notes = [
        { freq: 523.25, t: 0.35, d: 0.22 },
        { freq: 659.25, t: 0.52, d: 0.22 },
        { freq: 783.99, t: 0.69, d: 0.25 },
        { freq: 1046.5, t: 0.88, d: 0.7 },
      ];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.t);
        gain.gain.setValueAtTime(0.001, now + n.t);
        gain.gain.linearRampToValueAtTime(0.22, now + n.t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      }
    } catch {
      // Web Audio API may be blocked until user interaction
    }
  }

  const amountSpoken = safeProfit.toLocaleString('es-AR');
  const shout =
    safeProfit >= 15_000
      ? `¡GOOOOOOOL! ¡Golazo al ángulo de arbitraje! Adentro ${amountSpoken} pesos limpios, papá.`
      : `¡GOOOOOOOL! ¡Golazo de arbitraje! Adentro ${amountSpoken} pesos limpios.`;

  speakEsAr(shout, { rate: 1.1, pitch: 1.15, force: true });
}
