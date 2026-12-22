import { Howl, Howler } from 'howler';

export type AcousticZone = 'exterior' | 'hub' | 'room';

const DEFAULT_AMBIENT_SRC = ['/audio/gallery-ambient-piano.ogg'];
const DEFAULT_CLICK_SRC = ['/audio/artifact-click.wav'];
const AMBIENT_TARGET_VOLUME = 0.32;
const FALLBACK_TARGET_GAIN = 0.032;
const FADE_IN_MS = 1500;
const ACOUSTIC_RAMP_SECONDS = 1.4;
const ACOUSTIC_RAMP_MS = 1400;
const CHORD_FREQUENCIES = [174.61, 220.0, 261.63, 329.63] as const; // Fmaj7 pad
const FIRST_GESTURE_EVENTS = [
  'pointerdown',
  'wheel',
  'keydown',
  'touchstart',
] as const;

const ACOUSTIC_ZONE_PROFILES: Record<
  AcousticZone,
  { cutoffHz: number; gainMultiplier: number }
> = {
  exterior: { cutoffHz: 680, gainMultiplier: 0.72 },
  hub: { cutoffHz: 16000, gainMultiplier: 1.0 },
  room: { cutoffHz: 4800, gainMultiplier: 0.9 },
};

function clampCutoff(ctx: AudioContext, cutoffHz: number): number {
  const sampleRate = ctx.sampleRate || 44100;
  const maxFreq = Math.max(200, sampleRate * 0.45);
  return Math.min(cutoffHz, maxFreq);
}

function rampAcousticPair(
  ctx: AudioContext,
  filter: BiquadFilterNode,
  zoneGain: GainNode,
  profile: { cutoffHz: number; gainMultiplier: number }
): void {
  const now = ctx.currentTime;
  const targetCutoff = clampCutoff(ctx, profile.cutoffHz);
  const targetGain = profile.gainMultiplier;

  filter.frequency.cancelScheduledValues(now);
  filter.frequency.setValueAtTime(
    clampCutoff(ctx, filter.frequency.value || targetCutoff),
    now
  );
  filter.frequency.linearRampToValueAtTime(
    targetCutoff,
    now + ACOUSTIC_RAMP_SECONDS
  );

  zoneGain.gain.cancelScheduledValues(now);
  zoneGain.gain.setValueAtTime(
    Math.max(0.0001, zoneGain.gain.value || targetGain),
    now
  );
  zoneGain.gain.linearRampToValueAtTime(
    targetGain,
    now + ACOUSTIC_RAMP_SECONDS
  );
}

class GalleryAudioManager {
  private bgm: Howl | null = null;
  private clickSfx: Howl | null = null;
  private webAudioCtx: AudioContext | null = null;
  private fallbackDroneGain: GainNode | null = null;
  private fallbackFilter: BiquadFilterNode | null = null;
  private fallbackZoneGain: GainNode | null = null;
  private fallbackOscillators: OscillatorNode[] = [];
  private howlerFilterCtx: AudioContext | null = null;
  private howlerZoneFilter: BiquadFilterNode | null = null;
  private howlerZoneGain: GainNode | null = null;
  private paperNoiseBuffer: AudioBuffer | null = null;
  private paperNoiseSampleRate = 0;
  private pauseTimerId: number | null = null;

  private currentZone: AcousticZone = 'exterior';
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

    this.ensureHowlerAcousticChain();
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private ensureHowlerAcousticChain(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      if (!Howler.usingWebAudio || !Howler.ctx || !Howler.masterGain) {
        return false;
      }
      const ctx = Howler.ctx;
      if (ctx.state === 'closed') {
        return false;
      }

      if (
        this.howlerFilterCtx === ctx &&
        this.howlerZoneFilter &&
        this.howlerZoneGain
      ) {
        return true;
      }

      const profile = ACOUSTIC_ZONE_PROFILES[this.currentZone];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.7, ctx.currentTime);
      filter.frequency.setValueAtTime(
        clampCutoff(ctx, profile.cutoffHz),
        ctx.currentTime
      );

      const zoneGain = ctx.createGain();
      zoneGain.gain.setValueAtTime(profile.gainMultiplier, ctx.currentTime);

      Howler.masterGain.disconnect();
      Howler.masterGain.connect(filter);
      filter.connect(zoneGain);
      zoneGain.connect(ctx.destination);

      this.howlerFilterCtx = ctx;
      this.howlerZoneFilter = filter;
      this.howlerZoneGain = zoneGain;
      return true;
    } catch {
      return false;
    }
  }

  public setAcousticZone(zone: AcousticZone): void {
    this.currentZone = zone;
    if (typeof window === 'undefined') return;

    try {
      const profile = ACOUSTIC_ZONE_PROFILES[zone];

      if (this.initialized) {
        const attached = this.ensureHowlerAcousticChain();
        if (
          attached &&
          this.howlerFilterCtx &&
          this.howlerZoneFilter &&
          this.howlerZoneGain
        ) {
          rampAcousticPair(
            this.howlerFilterCtx,
            this.howlerZoneFilter,
            this.howlerZoneGain,
            profile
          );
        } else if (
          !this.useFallbackSynth &&
          this.bgm?.playing() &&
          !this.isMuted &&
          !(typeof document !== 'undefined' && document.hidden)
        ) {
          this.bgm.fade(
            this.bgm.volume(),
            AMBIENT_TARGET_VOLUME * profile.gainMultiplier,
            ACOUSTIC_RAMP_MS
          );
        }
      }

      if (
        this.webAudioCtx &&
        this.webAudioCtx.state !== 'closed' &&
        this.fallbackFilter &&
        this.fallbackZoneGain
      ) {
        rampAcousticPair(
          this.webAudioCtx,
          this.fallbackFilter,
          this.fallbackZoneGain,
          profile
        );
      }
    } catch {
      // Ignore Web Audio scheduling errors in headless or restricted environments
    }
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

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;

      if (!AudioCtx) return null;

      if (this.webAudioCtx?.state === 'closed') {
        this.webAudioCtx = null;
        this.fallbackDroneGain = null;
        this.fallbackFilter = null;
        this.fallbackZoneGain = null;
        this.fallbackOscillators = [];
      }

      if (!this.webAudioCtx) {
        this.webAudioCtx = new AudioCtx();
      }

      if (this.webAudioCtx.state === 'suspended') {
        this.webAudioCtx.resume().catch(() => {});
      }

      return this.webAudioCtx;
    } catch {
      return null;
    }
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
      const hasWebAudioChain = this.ensureHowlerAcousticChain();
      const targetVolume = hasWebAudioChain
        ? AMBIENT_TARGET_VOLUME
        : AMBIENT_TARGET_VOLUME *
          ACOUSTIC_ZONE_PROFILES[this.currentZone].gainMultiplier;

      if (!this.bgm.playing()) {
        this.bgm.volume(0);
        this.bgm.play();
      }
      this.bgm.fade(this.bgm.volume(), targetVolume, fadeMs);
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
      try {
        const now = this.webAudioCtx.currentTime;
        const gainParam = this.fallbackDroneGain.gain;
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
        gainParam.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
      } catch {
        // Ignore gain ramp errors if audio device is unavailable
      }
    }
  }

  private startFallbackAmbientChord(fadeMs: number): void {
    const ctx = this.ensureAudioContextResumed();
    if (!ctx) return;

    try {
      if (!this.fallbackDroneGain) {
        const profile = ACOUSTIC_ZONE_PROFILES[this.currentZone];
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.setValueAtTime(0.7, ctx.currentTime);
        filter.frequency.setValueAtTime(
          clampCutoff(ctx, profile.cutoffHz),
          ctx.currentTime
        );

        const zoneGain = ctx.createGain();
        zoneGain.gain.setValueAtTime(profile.gainMultiplier, ctx.currentTime);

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

        filter.connect(zoneGain);
        zoneGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        this.fallbackFilter = filter;
        this.fallbackZoneGain = zoneGain;
        this.fallbackDroneGain = masterGain;
      }

      const now = ctx.currentTime;
      const targetGain = this.isMuted ? 0.0001 : FALLBACK_TARGET_GAIN;
      const gainParam = this.fallbackDroneGain.gain;
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
      gainParam.linearRampToValueAtTime(targetGain, now + fadeMs / 1000);
    } catch {
      // Ignore fallback synth errors in environments without audio devices
    }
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

  public playPaperFlipFoley(): void {
    if (
      typeof window === 'undefined' ||
      this.isMuted ||
      !this.hasUnlocked ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }

    try {
      const ctx = this.ensureAudioContextResumed();
      if (!ctx) return;

      const sampleRate = ctx.sampleRate || 44100;
      if (
        !this.paperNoiseBuffer ||
        this.paperNoiseSampleRate !== sampleRate
      ) {
        const durationSec = 0.145;
        const length = Math.max(1, Math.floor(sampleRate * durationSec));
        const buffer = ctx.createBuffer(1, length, sampleRate);
        const channelData = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          channelData[i] = Math.random() * 2 - 1;
        }
        this.paperNoiseBuffer = buffer;
        this.paperNoiseSampleRate = sampleRate;
      }

      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = this.paperNoiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.15, now);
      filter.frequency.setValueAtTime(clampCutoff(ctx, 1150), now);
      filter.frequency.linearRampToValueAtTime(
        clampCutoff(ctx, 2150),
        now + 0.055
      );
      filter.frequency.linearRampToValueAtTime(
        clampCutoff(ctx, 980),
        now + 0.135
      );

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.024);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.135);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      source.onended = () => {
        try {
          source.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors on already torn down nodes
        }
      };

      source.start(now);
      source.stop(now + 0.14);
    } catch {
      // Ignore Web Audio foley errors in headless or restricted environments
    }
  }

  public playArchitecturalClickFoley(): void {
    if (
      typeof window === 'undefined' ||
      this.isMuted ||
      !this.hasUnlocked ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }

    try {
      const ctx = this.ensureAudioContextResumed();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.042);

      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.8, now);
      filter.frequency.setValueAtTime(clampCutoff(ctx, 720), now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // Ignore disconnect errors on already torn down nodes
        }
      };

      osc.start(now);
      osc.stop(now + 0.046);
    } catch {
      // Ignore Web Audio foley errors in headless or restricted environments
    }
  }

  private playProceduralClick(): void {
    try {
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
      filter.frequency.setValueAtTime(clampCutoff(ctx, 1200), now);

      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.055);
    } catch {
      // Ignore procedural click errors in headless environments
    }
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

    try {
      this.howlerZoneFilter?.disconnect();
      this.howlerZoneGain?.disconnect();
      this.fallbackFilter?.disconnect();
      this.fallbackZoneGain?.disconnect();
    } catch {
      // Ignore disconnect errors during teardown
    }

    this.howlerFilterCtx = null;
    this.howlerZoneFilter = null;
    this.howlerZoneGain = null;
    this.fallbackOscillators = [];
    this.fallbackFilter = null;
    this.fallbackZoneGain = null;
    this.fallbackDroneGain = null;
    this.paperNoiseBuffer = null;
    this.paperNoiseSampleRate = 0;
    this.currentZone = 'exterior';
    this.webAudioCtx?.close().catch(() => {});
    this.webAudioCtx = null;
    this.initialized = false;
    this.ambientActive = false;
    this.hasUnlocked = false;
  }
}

export const audioManager = new GalleryAudioManager();
