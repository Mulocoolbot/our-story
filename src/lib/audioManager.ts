import { Howl, Howler } from 'howler';

const DEFAULT_AMBIENT_SRC = ['/audio/gallery-ambient-piano.ogg'];
const DEFAULT_CLICK_SRC = ['/audio/artifact-click.wav'];
const AMBIENT_TARGET_VOLUME = 0.32;
const FADE_IN_MS = 1500;
const CHORD_FREQUENCIES = [174.61, 220.0, 261.63, 329.63] as const; // Fmaj7 pad
const FIRST_GESTURE_EVENTS = [
  'pointerdown',
  'wheel',
  'keydown',
  'touchstart',
] as const;

class GalleryAudioManager {
  private bgm: Howl | null = null;
  private clickSfx: Howl | null = null;
  private webAudioCtx: AudioContext | null = null;
  private fallbackDroneGain: GainNode | null = null;
  private fallbackOscillators: OscillatorNode[] = [];
  private pauseTimerId: number | null = null;

  private initialized = false;
  private isMuted = false;
  private useFallbackSynth = false;
  private wasPlayingBeforeHide = false;
  private ambientActive = false;
  private hasUnlocked = false;
  private disarmAutoUnlockFn: (() => void) | null = null;

  public armAutoUnlock(onUnlocked?: (ready: boolean) => void): () => void {
    if (typeof window === 'undefined') return () => {};

    if (this.hasUnlocked) {
      if (!this.isMuted && !this.ambientActive) {
        this.unlockAndStart();
      }
      onUnlocked?.(true);
      return () => {};
    }

    this.disarmAutoUnlock();

    const handleFirstGesture = () => {
      this.disarmAutoUnlock();
      this.hasUnlocked = true;
      const ready = this.unlockAndStart();
      onUnlocked?.(ready);
    };

    for (const eventName of FIRST_GESTURE_EVENTS) {
      window.addEventListener(eventName, handleFirstGesture, {
        once: true,
        passive: true,
      });
    }

    const disarm = () => {
      for (const eventName of FIRST_GESTURE_EVENTS) {
        window.removeEventListener(eventName, handleFirstGesture);
      }
      if (this.disarmAutoUnlockFn === disarm) {
        this.disarmAutoUnlockFn = null;
      }
    };

    this.disarmAutoUnlockFn = disarm;
    return disarm;
  }

  private disarmAutoUnlock(): void {
    if (this.disarmAutoUnlockFn) {
      const fn = this.disarmAutoUnlockFn;
      this.disarmAutoUnlockFn = null;
      fn();
    }
  }

  public unlockAndStart(): boolean {
    if (typeof window === 'undefined') return false;

    this.disarmAutoUnlock();
    this.hasUnlocked = true;

    if (!this.initialized) {
      this.init();
    }

    this.ensureAudioContextResumed();
    this.ambientActive = true;

    if (!this.isMuted) {
      this.startAmbientPlayback(FADE_IN_MS);
    }

    return true;
  }

  private init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    this.bgm = new Howl({
      src: DEFAULT_AMBIENT_SRC,
      loop: true,
      volume: 0,
      preload: true,
      onloaderror: () => {
        this.activateFallbackSynth();
      },
      onplayerror: () => {
        this.activateFallbackSynth();
      },
    });

    this.clickSfx = new Howl({
      src: DEFAULT_CLICK_SRC,
      volume: 0.28,
      preload: true,
      onloaderror: () => {
        this.useFallbackSynth = true;
      },
      onplayerror: () => {
        this.useFallbackSynth = true;
      },
    });

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;

    if (document.hidden) {
      this.wasPlayingBeforeHide =
        this.ambientActive &&
        !this.isMuted &&
        (Boolean(this.bgm?.playing()) || Boolean(this.fallbackDroneGain));
      this.fadeOutAndPause(250);
      return;
    }

    if (this.wasPlayingBeforeHide && !this.isMuted) {
      this.startAmbientPlayback(650);
    }
  };

  private activateFallbackSynth(): void {
    this.useFallbackSynth = true;
    if (this.ambientActive && !this.isMuted) {
      this.startFallbackAmbientChord(FADE_IN_MS);
    }
  }

  private ensureAudioContextResumed(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioCtx) return null;

    if (!this.webAudioCtx) {
      this.webAudioCtx = new AudioCtx();
    }

    if (this.webAudioCtx.state === 'suspended') {
      this.webAudioCtx.resume().catch(() => {});
    }

    return this.webAudioCtx;
  }

  private clearPendingPauseTimer(): void {
    if (this.pauseTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.pauseTimerId);
      this.pauseTimerId = null;
    }
  }

  private startAmbientPlayback(fadeMs: number): void {
    if (this.isMuted) return;
    this.clearPendingPauseTimer();

    if (!this.useFallbackSynth && this.bgm) {
      if (!this.bgm.playing()) {
        this.bgm.volume(0);
        this.bgm.play();
      }
      this.bgm.fade(this.bgm.volume(), AMBIENT_TARGET_VOLUME, fadeMs);
      return;
    }

    this.startFallbackAmbientChord(fadeMs);
  }

  private fadeOutAndPause(fadeMs: number): void {
    this.clearPendingPauseTimer();

    if (this.bgm?.playing()) {
      const currentVol = this.bgm.volume();
      this.bgm.fade(currentVol, 0, fadeMs);
      if (typeof window !== 'undefined') {
        this.pauseTimerId = window.setTimeout(() => {
          this.bgm?.pause();
          this.pauseTimerId = null;
        }, fadeMs + 20);
      }
    }

    if (this.webAudioCtx && this.fallbackDroneGain) {
      const now = this.webAudioCtx.currentTime;
      const gainParam = this.fallbackDroneGain.gain;
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
      gainParam.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
    }
  }

  private startFallbackAmbientChord(fadeMs: number): void {
    const ctx = this.ensureAudioContextResumed();
    if (!ctx) return;

    if (!this.fallbackDroneGain) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      this.fallbackOscillators = CHORD_FREQUENCIES.map((freq, index) => {
        const osc = ctx.createOscillator();
        osc.type = index % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        const voiceGain = ctx.createGain();
        voiceGain.gain.setValueAtTime(0.25, ctx.currentTime);

        osc.connect(voiceGain);
        voiceGain.connect(filter);
        osc.start();
        return osc;
      });

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);
      this.fallbackDroneGain = masterGain;
    }

    const now = ctx.currentTime;
    const targetGain = this.isMuted ? 0.0001 : 0.032;
    const gainParam = this.fallbackDroneGain.gain;
    gainParam.cancelScheduledValues(now);
    gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
    gainParam.linearRampToValueAtTime(targetGain, now + fadeMs / 1000);
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;

    if (typeof window === 'undefined') return;
    Howler.mute(muted);

    if (muted) {
      this.fadeOutAndPause(200);
      return;
    }

    if (this.ambientActive) {
      this.ensureAudioContextResumed();
      this.startAmbientPlayback(600);
    } else if (this.hasUnlocked) {
      this.unlockAndStart();
    }
  }

  public pauseForRouteLeave(): void {
    this.fadeOutAndPause(250);
  }

  public playArtifactClick(): void {
    if (typeof window === 'undefined' || this.isMuted) return;

    if (!this.initialized) {
      this.init();
    }

    if (!this.useFallbackSynth && this.clickSfx?.state() === 'loaded') {
      this.clickSfx.play();
      return;
    }

    this.playProceduralClick();
  }

  private playProceduralClick(): void {
    const ctx = this.ensureAudioContextResumed();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, now);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.055);
  }

  public dispose(): void {
    this.disarmAutoUnlock();
    this.clearPendingPauseTimer();

    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange
      );
    }

    this.bgm?.unload();
    this.clickSfx?.unload();
    Howler.unload();

    this.fallbackOscillators.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // Oscillator might already be stopped
      }
    });

    this.fallbackOscillators = [];
    this.fallbackDroneGain = null;
    this.webAudioCtx?.close().catch(() => {});
    this.webAudioCtx = null;
    this.initialized = false;
    this.ambientActive = false;
    this.hasUnlocked = false;
  }
}

export const audioManager = new GalleryAudioManager();
