import { useCallback, useEffect, useRef } from "react";

interface SoundPreferences {
  enabled: boolean;
  volume: number;
}

export function useAdminSound({ enabled, volume }: SoundPreferences) {
  const contextRef = useRef<AudioContext | null>(null);

  useEffect(() => () => { void contextRef.current?.close(); }, []);

  const play = useCallback((kind: "sale" | "goal" | "test" = "sale") => {
    if (!enabled && kind !== "test") return;
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = contextRef.current ?? new AudioContextClass();
    contextRef.current = context;
    if (context.state === "suspended") void context.resume();

    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(volume / 100, 0.04) * 0.22, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    gain.connect(context.destination);

    const notes = kind === "goal" ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880, 1174.66];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = index === notes.length - 1 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(now + index * 0.09);
      oscillator.stop(now + 0.48 + index * 0.09);
    });
  }, [enabled, volume]);

  return { play };
}