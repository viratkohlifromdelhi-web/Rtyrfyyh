import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { bgMusicPlayer } from '../../utils/musicSynth';
import {
  MODINO_30_LINES,
  MODINO_SHAKE_COOLDOWN_MS,
  MODINO_SHAKE_THRESHOLD,
  computeClampedEyeOffset,
  isMidnightPajamaHourIST,
  isShakeSpike,
  type ModinoSectionProp,
} from './modinoTypes';

interface UseModinoSensorsOptions {
  enabled: boolean;
  isTucked: boolean;
  avatarRef: RefObject<HTMLElement | null>;
  onShakeDizzy: () => void;
  onLowBatteryYawn: () => void;
  onMicMessage?: (message: string) => void;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export function useModinoSensors({
  enabled,
  isTucked,
  avatarRef,
  onShakeDizzy,
  onLowBatteryYawn,
  onMicMessage,
}: UseModinoSensorsOptions) {
  const [eyeOffset, setEyeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sectionProp, setSectionProp] = useState<ModinoSectionProp>('none');
  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(false);
  const [isCharging, setIsCharging] = useState<boolean>(false);
  const [isLowBattery, setIsLowBattery] = useState<boolean>(false);
  const [isMidnightPajama, setIsMidnightPajama] = useState<boolean>(() =>
    isMidnightPajamaHourIST(),
  );
  const [isMicBounceOn, setIsMicBounceOn] = useState<boolean>(false);
  const [soundBounceLevel, setSoundBounceLevel] = useState<number>(0);

  const onShakeDizzyRef = useRef(onShakeDizzy);
  const onLowBatteryYawnRef = useRef(onLowBatteryYawn);
  const onMicMessageRef = useRef(onMicMessage);

  useEffect(() => {
    onShakeDizzyRef.current = onShakeDizzy;
    onLowBatteryYawnRef.current = onLowBatteryYawn;
    onMicMessageRef.current = onMicMessage;
  }, [onShakeDizzy, onLowBatteryYawn, onMicMessage]);

  // 14. Tap Eye-Tracking (passive window pointerdown -> +-2.5px clamped for 1.2s)
  const eyeResetTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled || isTucked) {
      setEyeOffset({ x: 0, y: 0 });
      return;
    }
    const handlePointerDown = (e: PointerEvent) => {
      const el = avatarRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const offset = computeClampedEyeOffset(e.clientX, e.clientY, cx, cy, 2.5);
      setEyeOffset(offset);
      if (eyeResetTimerRef.current !== null) {
        window.clearTimeout(eyeResetTimerRef.current);
      }
      eyeResetTimerRef.current = window.setTimeout(() => {
        setEyeOffset({ x: 0, y: 0 });
        eyeResetTimerRef.current = null;
      }, 1200);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      if (eyeResetTimerRef.current !== null) {
        window.clearTimeout(eyeResetTimerRef.current);
        eyeResetTimerRef.current = null;
      }
    };
  }, [enabled, isTucked, avatarRef]);

  // 17. Shake-to-Dizzy (passive devicemotion in try/catch, > 22 m/s^2, 10s cooldown)
  const lastShakeMsRef = useRef<number>(0);
  const prevAccelRef = useRef<{ x: number; y: number; z: number } | null>(null);
  useEffect(() => {
    if (!enabled || isTucked || typeof window === 'undefined') return;
    if (!('DeviceMotionEvent' in window)) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      try {
        const accel = event.accelerationIncludingGravity ?? event.acceleration;
        if (!accel) return;
        const ax = accel.x ?? 0;
        const ay = accel.y ?? 0;
        const az = accel.z ?? 0;
        if (prevAccelRef.current === null) {
          prevAccelRef.current = { x: ax, y: ay, z: az };
          return;
        }
        const prev = prevAccelRef.current;
        prevAccelRef.current = { x: ax, y: ay, z: az };

        const now = Date.now();
        if (now - lastShakeMsRef.current < MODINO_SHAKE_COOLDOWN_MS) return;
        if (isShakeSpike(ax, ay, az, prev.x, prev.y, prev.z, MODINO_SHAKE_THRESHOLD)) {
          lastShakeMsRef.current = now;
          onShakeDizzyRef.current();
        }
      } catch {
        // Safely ignore motion permission or sensor errors
      }
    };

    try {
      window.addEventListener('devicemotion', handleMotion, { passive: true });
    } catch {
      return;
    }

    return () => {
      try {
        window.removeEventListener('devicemotion', handleMotion);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [enabled, isTucked]);

  // 18. Battery-Aware Moods (safe getBattery fallback)
  const lastBatteryYawnMsRef = useRef<number>(0);
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined') return;
    const navWithBattery = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (typeof navWithBattery.getBattery !== 'function') return;

    let batteryObj: BatteryManagerLike | null = null;
    let isDisposed = false;

    const syncBattery = () => {
      if (!batteryObj || isDisposed) return;
      const charging = Boolean(batteryObj.charging);
      const low = batteryObj.level <= 0.2 && !charging;
      setIsCharging(charging);
      setIsLowBattery(low);
      if (low && Date.now() - lastBatteryYawnMsRef.current >= 90_000) {
        lastBatteryYawnMsRef.current = Date.now();
        onLowBatteryYawnRef.current();
      }
    };

    navWithBattery
      .getBattery()
      .then((bat) => {
        if (isDisposed || !bat) return;
        batteryObj = bat;
        syncBattery();
        bat.addEventListener?.('levelchange', syncBattery);
        bat.addEventListener?.('chargingchange', syncBattery);
      })
      .catch(() => {
        // Silently ignore unsupported battery API
      });

    return () => {
      isDisposed = true;
      batteryObj?.removeEventListener?.('levelchange', syncBattery);
      batteryObj?.removeEventListener?.('chargingchange', syncBattery);
    };
  }, [enabled]);

  // Periodic low-battery yawn reminder when battery remains <= 20% unplugged
  useEffect(() => {
    if (!enabled || isTucked || !isLowBattery || isCharging) return;
    const id = window.setInterval(() => {
      if (Date.now() - lastBatteryYawnMsRef.current >= 95_000) {
        lastBatteryYawnMsRef.current = Date.now();
        onLowBatteryYawnRef.current();
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [enabled, isTucked, isLowBattery, isCharging]);

  // 12. Section-Aware Costumes via IntersectionObserver (handles lazy Suspense mounts)
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const ratios = new Map<ModinoSectionProp, number>();
    const observedEls = new Set<Element>();

    const updateWinner = () => {
      let bestProp: ModinoSectionProp = 'none';
      let bestRatio = 0.22;
      ratios.forEach((ratio, prop) => {
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestProp = prop;
        }
      });
      setSectionProp(bestProp);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const prop = (entry.target as HTMLElement).dataset.modinoSectionProp as
            | ModinoSectionProp
            | undefined;
          if (!prop) continue;
          ratios.set(prop, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        updateWinner();
      },
      { threshold: [0, 0.2, 0.4, 0.65] },
    );

    const targets: Array<{ selector: string; prop: ModinoSectionProp }> = [
      { selector: '#case-file, [data-testid="case-file-section"]', prop: 'case_file' },
      { selector: '#tapli-arena, [data-testid="tapli-arena-section"]', prop: 'tapli_arena' },
      { selector: '#time-capsule, [data-testid="time-capsule-section"]', prop: 'time_capsule' },
      {
        selector: '#make-a-wish, [data-testid="hero-section"]',
        prop: 'cake_hero',
      },
    ];

    const attachTargets = () => {
      for (const item of targets) {
        const nodes = document.querySelectorAll(item.selector);
        nodes.forEach((node) => {
          if (observedEls.has(node)) return;
          (node as HTMLElement).dataset.modinoSectionProp = item.prop;
          observer.observe(node);
          observedEls.add(node);
        });
      }
    };

    attachTargets();
    const rescanA = window.setTimeout(attachTargets, 1400);
    const rescanB = window.setTimeout(attachTargets, 4000);

    return () => {
      window.clearTimeout(rescanA);
      window.clearTimeout(rescanB);
      observer.disconnect();
    };
  }, [enabled]);

  // 13. Music Rhythm Bounce (subscribe to bgMusicPlayer)
  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = bgMusicPlayer.subscribe((state) => {
      setIsMusicPlaying(Boolean(state.isPlaying));
    });
    return () => {
      unsubscribe();
    };
  }, [enabled]);

  // 19. Midnight Pajama Mode (11:00 PM to 5:00 AM IST)
  useEffect(() => {
    if (!enabled) return;
    const syncIst = () => setIsMidnightPajama(isMidnightPajamaHourIST());
    syncIst();
    const id = window.setInterval(syncIst, 60_000);
    return () => window.clearInterval(id);
  }, [enabled]);

  // 21. 100% Opt-In Talk-to-Modino Sound Bounce (strictly local AnalyserNode RMS only, ZERO recording)
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);

  const stopMicBounce = useCallback((silent: boolean = true) => {
    if (micRafRef.current !== null) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      try {
        void micCtxRef.current.close();
      } catch {
        // Ignore close errors
      }
      micCtxRef.current = null;
    }
    setIsMicBounceOn(false);
    setSoundBounceLevel(0);
    if (!silent) {
      onMicMessageRef.current?.(MODINO_30_LINES.micBounceOff);
    }
  }, []);

  const toggleMicBounce = useCallback(async () => {
    if (isMicBounceOn) {
      stopMicBounce(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      onMicMessageRef.current?.(MODINO_30_LINES.micDenied);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const AudioCtxCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) {
        stream.getTracks().forEach((t) => t.stop());
        onMicMessageRef.current?.(MODINO_30_LINES.micDenied);
        return;
      }

      const ctx = new AudioCtxCtor();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setIsMicBounceOn(true);
      onMicMessageRef.current?.(MODINO_30_LINES.micBounceOn);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastUpdate = 0;

      const sampleLoop = (now: number) => {
        if (!micCtxRef.current) return;
        if (now - lastUpdate >= 45) {
          lastUpdate = now;
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          const level = Math.max(0, Math.min(1, (rms - 0.018) * 5.2));
          setSoundBounceLevel(level);
        }
        micRafRef.current = window.requestAnimationFrame(sampleLoop);
      };
      micRafRef.current = window.requestAnimationFrame(sampleLoop);
    } catch {
      stopMicBounce(true);
      onMicMessageRef.current?.(MODINO_30_LINES.micDenied);
    }
  }, [isMicBounceOn, stopMicBounce]);

  // Immediately stop mic tracks on tuck, tab visibility hide, or unmount
  useEffect(() => {
    if (isTucked && isMicBounceOn) {
      stopMicBounce(true);
    }
  }, [isTucked, isMicBounceOn, stopMicBounce]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && micStreamRef.current) {
        stopMicBounce(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopMicBounce(true);
    };
  }, [stopMicBounce]);

  return {
    eyeOffset,
    sectionProp,
    isMusicPlaying,
    isCharging,
    isLowBattery,
    isMidnightPajama,
    isMicBounceOn,
    soundBounceLevel,
    toggleMicBounce,
    stopMicBounce,
  };
}
