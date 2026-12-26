import type {
  Channel,
  EffectSlot,
  MixerTrack,
  ProjectData,
  TransportMode,
} from '../types/daw';
import { midiToFreq } from './presets';
import { encodeWavFromAudioBuffer } from './storage';

interface MixerBus {
  input: GainNode;
  fxInput: GainNode;
  fxOutput: GainNode;
  panner: StereoPannerNode;
  fader: GainNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
  splitter: ChannelSplitterNode;
  fxNodes: AudioNode[];
  fxSignature: string;
}

interface ActiveVoice {
  stop: (at?: number) => void;
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0.1, amount * 95);
  const n = 2048;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const deg = Math.PI / 180;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  return buffer;
}

function createImpulseResponse(
  ctx: BaseAudioContext,
  decaySec: number,
  dampingHz: number,
  preDelaySec = 0.015
): AudioBuffer {
  const rate = ctx.sampleRate;
  const preSamples = Math.floor(rate * Math.max(0, Math.min(0.12, preDelaySec)));
  const length = Math.max(1024, Math.floor(rate * Math.max(0.2, Math.min(6, decaySec))) + preSamples);
  const buffer = ctx.createBuffer(2, length, rate);
  const alpha = Math.exp((-2 * Math.PI * Math.max(400, dampingHz)) / rate);

  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let lp = 0;
    for (let i = preSamples; i < length; i++) {
      const t = (i - preSamples) / (length - preSamples);
      const env = Math.pow(1 - t, 2.4) * Math.exp(-3.2 * t);
      const white = Math.random() * 2 - 1;
      lp = lp * alpha + white * (1 - alpha);
      data[i] = lp * env;
    }
  }
  return buffer;
}

function buildEffectChain(
  ctx: BaseAudioContext,
  effects: EffectSlot[],
  input: GainNode,
  output: GainNode
): AudioNode[] {
  const createdNodes: AudioNode[] = [];
  let current: AudioNode = input;

  for (const fx of effects) {
    if (!fx.enabled) continue;

    if (fx.type === 'eq3') {
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 180;
      low.gain.value = Number(fx.params.lowGain ?? 0);

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = Number(fx.params.midFreq ?? 1100);
      mid.Q.value = Math.max(0.2, Number(fx.params.midQ ?? 1.2));
      mid.gain.value = Number(fx.params.midGain ?? 0);

      const high = ctx.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 4200;
      high.gain.value = Number(fx.params.highGain ?? 0);

      current.connect(low);
      low.connect(mid);
      mid.connect(high);
      current = high;
      createdNodes.push(low, mid, high);
    } else if (fx.type === 'filter') {
      const f = ctx.createBiquadFilter();
      const mode = String(fx.params.mode ?? 'lowpass');
      f.type = mode === 'highpass' || mode === 'bandpass' ? mode : 'lowpass';
      f.frequency.value = Math.max(40, Math.min(18000, Number(fx.params.cutoff ?? 1800)));
      f.Q.value = Math.max(0.3, Math.min(18, Number(fx.params.resonance ?? 2.5)));
      current.connect(f);
      current = f;
      createdNodes.push(f);
    } else if (fx.type === 'distortion') {
      const mix = Math.max(0, Math.min(1, Number(fx.params.mix ?? 0.45)));
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const out = ctx.createGain();
      dry.gain.value = 1 - mix * 0.5;
      wet.gain.value = mix;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(Number(fx.params.drive ?? 0.35));
      shaper.oversample = '2x';

      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = Math.max(500, Math.min(16000, Number(fx.params.tone ?? 3600)));

      current.connect(dry);
      dry.connect(out);
      current.connect(shaper);
      shaper.connect(tone);
      tone.connect(wet);
      wet.connect(out);
      current = out;
      createdNodes.push(dry, wet, out, shaper, tone);
    } else if (fx.type === 'delay') {
      const mix = Math.max(0, Math.min(1, Number(fx.params.mix ?? 0.28)));
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const out = ctx.createGain();
      dry.gain.value = 1;
      wet.gain.value = mix;

      const delay = ctx.createDelay(2.0);
      delay.delayTime.value = Math.max(0.03, Math.min(1.5, Number(fx.params.time ?? 0.36)));

      const feedback = ctx.createGain();
      feedback.gain.value = Math.max(0, Math.min(0.86, Number(fx.params.feedback ?? 0.38)));

      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = Math.max(400, Math.min(14000, Number(fx.params.tone ?? 3200)));

      current.connect(dry);
      dry.connect(out);
      current.connect(delay);
      delay.connect(tone);
      tone.connect(feedback);
      feedback.connect(delay);
      tone.connect(wet);
      wet.connect(out);

      current = out;
      createdNodes.push(dry, wet, out, delay, feedback, tone);
    } else if (fx.type === 'reverb') {
      const mix = Math.max(0, Math.min(1, Number(fx.params.mix ?? 0.26)));
      const decay = Math.max(0.2, Math.min(5.5, Number(fx.params.decay ?? 2.2)));
      const damping = Math.max(500, Math.min(12000, Number(fx.params.damping ?? 4200)));
      const preDelay = Math.max(0, Math.min(0.1, Number(fx.params.preDelay ?? 0.02)));

      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const out = ctx.createGain();
      dry.gain.value = 1;
      wet.gain.value = mix;

      const conv = ctx.createConvolver();
      conv.buffer = createImpulseResponse(ctx, decay, damping, preDelay);

      current.connect(dry);
      dry.connect(out);
      current.connect(conv);
      conv.connect(wet);
      wet.connect(out);

      current = out;
      createdNodes.push(dry, wet, out, conv);
    } else if (fx.type === 'chorus') {
      const mix = Math.max(0, Math.min(1, Number(fx.params.mix ?? 0.35)));
      const rate = Math.max(0.1, Math.min(8, Number(fx.params.rate ?? 1.4)));
      const depth = Math.max(0.05, Math.min(1, Number(fx.params.depth ?? 0.45)));

      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const out = ctx.createGain();
      dry.gain.value = 1;
      wet.gain.value = mix * 0.7;

      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = 0.022;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = rate;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.006 * depth;
      lfo.connect(lfoGain);
      lfoGain.connect(delay.delayTime);
      lfo.start();

      current.connect(dry);
      dry.connect(out);
      current.connect(delay);
      delay.connect(wet);
      wet.connect(out);

      current = out;
      createdNodes.push(dry, wet, out, delay, lfo, lfoGain);
    } else if (fx.type === 'compressor') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = Math.max(-50, Math.min(0, Number(fx.params.threshold ?? -18)));
      comp.ratio.value = Math.max(1, Math.min(20, Number(fx.params.ratio ?? 4)));
      comp.attack.value = Math.max(0.001, Math.min(0.5, Number(fx.params.attack ?? 0.01)));
      comp.release.value = Math.max(0.01, Math.min(1, Number(fx.params.release ?? 0.18)));
      comp.knee.value = Math.max(0, Math.min(40, Number(fx.params.knee ?? 8)));
      current.connect(comp);
      current = comp;
      createdNodes.push(comp);
    }
  }

  current.connect(output);
  return createdNodes;
}

function triggerSynthVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
  channel: Channel,
  midiPitch: number,
  velocity: number,
  startTime: number,
  durationSec: number,
  sustainIndefinitely = false
): ActiveVoice {
  const s = channel.synth;
  const vel = Math.max(0.02, Math.min(1, velocity));
  const outGain = ctx.createGain();
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, channel.pan));
  outGain.gain.value = channel.volume * vel;
  outGain.connect(panner);
  panner.connect(destination);

  const stops: Array<(t: number) => void> = [];

  // Drum synthesis paths
  if (channel.kind === 'drum-kick') {
    const osc = ctx.createOscillator();
    const clickOsc = ctx.createOscillator();
    const env = ctx.createGain();
    const clickEnv = ctx.createGain();
    const drive = ctx.createWaveShaper();
    const basePitch = 52 * Math.pow(2, (s.pitch + (midiPitch - 60) * 0.25) / 12);
    const decay = Math.max(0.1, s.decay);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(basePitch * 3.1, startTime);
    osc.frequency.exponentialRampToValueAtTime(basePitch, startTime + 0.048);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, basePitch * 0.72), startTime + decay);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(1.15, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay + 0.04);

    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(180 + s.tone * 520, startTime);
    clickOsc.frequency.exponentialRampToValueAtTime(60, startTime + 0.018);
    clickEnv.gain.setValueAtTime(0.45 * s.tone, startTime);
    clickEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.022);

    drive.curve = makeDistortionCurve(Math.max(0.05, s.drive));

    osc.connect(env);
    clickOsc.connect(clickEnv);
    env.connect(drive);
    clickEnv.connect(drive);
    drive.connect(outGain);

    osc.start(startTime);
    clickOsc.start(startTime);
    osc.stop(startTime + decay + 0.08);
    clickOsc.stop(startTime + 0.05);
    return { stop: () => {} };
  }

  if (channel.kind === 'drum-snare') {
    const decay = Math.max(0.08, s.decay);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 900 + s.tone * 1400;
    const noiseEnv = ctx.createGain();
    noiseEnv.gain.setValueAtTime(0.85, startTime);
    noiseEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    const bodyFreq = 185 * Math.pow(2, s.pitch / 12);
    body.frequency.setValueAtTime(bodyFreq * 1.45, startTime);
    body.frequency.exponentialRampToValueAtTime(bodyFreq, startTime + 0.035);
    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.65, startTime);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + decay * 0.65);

    noise.connect(bp);
    bp.connect(noiseEnv);
    noiseEnv.connect(outGain);
    body.connect(bodyEnv);
    bodyEnv.connect(outGain);

    noise.start(startTime);
    noise.stop(startTime + decay + 0.05);
    body.start(startTime);
    body.stop(startTime + decay + 0.05);
    return { stop: () => {} };
  }

  if (channel.kind === 'drum-clap') {
    const decay = Math.max(0.1, s.decay);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + s.tone * 900;
    filter.Q.value = 1.4;
    filter.connect(outGain);

    [0, 0.011, 0.022, 0.034].forEach((offset, idx) => {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const g = ctx.createGain();
      const tail = idx === 3 ? decay : 0.035;
      g.gain.setValueAtTime(idx === 3 ? 0.85 : 0.6, startTime + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + offset + tail);
      noise.connect(g);
      g.connect(filter);
      noise.start(startTime + offset);
      noise.stop(startTime + offset + tail + 0.02);
    });
    return { stop: () => {} };
  }

  if (channel.kind === 'drum-hihat' || channel.kind === 'drum-openhat') {
    const isOpen = channel.kind === 'drum-openhat';
    const decay = isOpen ? Math.max(0.14, s.decay) : Math.max(0.025, Math.min(0.16, s.decay));
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5800 + s.tone * 2800 + s.pitch * 120;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 9500;
    bp.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(isOpen ? 0.5 : 0.45, startTime + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(outGain);
    noise.start(startTime);
    noise.stop(startTime + decay + 0.04);
    return { stop: () => {} };
  }

  if (channel.kind === 'drum-rim') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const base = 460 * Math.pow(2, s.pitch / 12);
    osc.frequency.setValueAtTime(base * 2.2, startTime);
    osc.frequency.exponentialRampToValueAtTime(base, startTime + 0.015);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600 + s.tone * 1200;
    bp.Q.value = 3.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.75, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.06);
    osc.connect(bp);
    bp.connect(env);
    env.connect(outGain);
    osc.start(startTime);
    osc.stop(startTime + 0.08);
    return { stop: () => {} };
  }

  if (channel.kind === 'drum-tom') {
    const decay = Math.max(0.12, s.decay);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const base = 128 * Math.pow(2, (s.pitch + (midiPitch - 60) * 0.5) / 12);
    osc.frequency.setValueAtTime(base * 1.9, startTime);
    osc.frequency.exponentialRampToValueAtTime(base, startTime + 0.055);
    osc.frequency.exponentialRampToValueAtTime(base * 0.85, startTime + decay);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(0.95, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
    osc.connect(env);
    env.connect(outGain);
    osc.start(startTime);
    osc.stop(startTime + decay + 0.05);
    return { stop: () => {} };
  }

  // Melodic virtual instruments
  const freq = midiToFreq(midiPitch + s.pitch);
  const attack = Math.max(0.002, s.attack);
  const decay = Math.max(0.02, s.decay);
  const sustain = Math.max(0.001, Math.min(1, s.sustain));
  const release = Math.max(0.02, s.release);

  const filter = ctx.createBiquadFilter();
  filter.type = s.filterType;
  const baseCutoff = Math.max(60, Math.min(16000, s.cutoff));
  const peakCutoff = Math.max(80, Math.min(18000, baseCutoff + s.filterEnvAmount * vel));
  filter.frequency.setValueAtTime(baseCutoff, startTime);
  filter.frequency.linearRampToValueAtTime(peakCutoff, startTime + attack + 0.008);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(80, baseCutoff + (peakCutoff - baseCutoff) * sustain * 0.35),
    startTime + attack + decay
  );
  filter.Q.value = Math.max(0.5, Math.min(18, s.resonance));

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, startTime);
  amp.gain.linearRampToValueAtTime(0.45, startTime + attack);
  amp.gain.linearRampToValueAtTime(Math.max(0.0005, 0.45 * sustain), startTime + attack + decay);

  if (s.drive > 0.02) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(s.drive * 0.7);
    filter.connect(shaper);
    shaper.connect(amp);
  } else {
    filter.connect(amp);
  }
  amp.connect(outGain);

  if (channel.kind === 'synth-fm') {
    const carrier = ctx.createOscillator();
    carrier.type = s.osc1Wave || 'sine';
    carrier.frequency.setValueAtTime(freq, startTime);

    const mod = ctx.createOscillator();
    mod.type = s.osc2Wave || 'sine';
    mod.frequency.setValueAtTime(freq * Math.max(0.5, s.fmRatio), startTime);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(s.fmIndex * vel * 1.4, startTime);
    modGain.gain.exponentialRampToValueAtTime(
      Math.max(1, s.fmIndex * 0.25),
      startTime + attack + decay
    );

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);

    carrier.start(startTime);
    mod.start(startTime);
    stops.push((t) => {
      try {
        carrier.stop(t);
        mod.stop(t);
      } catch {
        // already stopped
      }
    });
  } else {
    // Sub / Acid / Pad multi-oscillator engine
    const osc1 = ctx.createOscillator();
    osc1.type = s.osc1Wave;
    osc1.frequency.setValueAtTime(freq, startTime);
    const g1 = ctx.createGain();
    g1.gain.value = 0.75;
    osc1.connect(g1);
    g1.connect(filter);
    osc1.start(startTime);
    stops.push((t) => {
      try {
        osc1.stop(t);
      } catch {
        // ignore
      }
    });

    if (s.osc2Mix > 0.01) {
      const osc2 = ctx.createOscillator();
      osc2.type = s.osc2Wave;
      osc2.frequency.setValueAtTime(freq * Math.pow(2, s.osc2Octave), startTime);
      osc2.detune.value = s.osc2Detune;
      const g2 = ctx.createGain();
      g2.gain.value = s.osc2Mix * 0.65;
      osc2.connect(g2);
      g2.connect(filter);
      osc2.start(startTime);
      stops.push((t) => {
        try {
          osc2.stop(t);
        } catch {
          // ignore
        }
      });

      if (channel.kind === 'synth-pad') {
        const osc3 = ctx.createOscillator();
        osc3.type = 'sawtooth';
        osc3.frequency.setValueAtTime(freq, startTime);
        osc3.detune.value = -s.osc2Detune * 1.15;
        const g3 = ctx.createGain();
        g3.gain.value = s.osc2Mix * 0.45;
        osc3.connect(g3);
        g3.connect(filter);
        osc3.start(startTime);
        stops.push((t) => {
          try {
            osc3.stop(t);
          } catch {
            // ignore
          }
        });
      }
    }

    if (s.subMix > 0.01) {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, startTime);
      const gs = ctx.createGain();
      gs.gain.value = s.subMix * 0.7;
      sub.connect(gs);
      gs.connect(filter);
      sub.start(startTime);
      stops.push((t) => {
        try {
          sub.stop(t);
        } catch {
          // ignore
        }
      });
    }

    if (s.lfoDepth > 0.01) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = Math.max(0.1, s.lfoRate);
      const lg = ctx.createGain();
      lg.gain.value = s.lfoDepth * 900;
      lfo.connect(lg);
      lg.connect(filter.frequency);
      lfo.start(startTime);
      stops.push((t) => {
        try {
          lfo.stop(t);
        } catch {
          // ignore
        }
      });
    }
  }

  let released = false;
  const stopVoice = (atTime?: number) => {
    if (released) return;
    released = true;
    const t = atTime ?? ctx.currentTime;
    try {
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(Math.max(0.0001, amp.gain.value), t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + release);
    } catch {
      // ignore
    }
    const end = t + release + 0.05;
    stops.forEach((fn) => fn(end));
  };

  if (!sustainIndefinitely) {
    const releaseAt = startTime + Math.max(0.04, durationSec);
    stopVoice(releaseAt);
  }

  return { stop: stopVoice };
}

class PulseAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private buses = new Map<string, MixerBus>();
  private audioBuffers = new Map<string, AudioBuffer>();
  private liveVoices = new Map<string, ActiveVoice>();
  private activeAudioSources: AudioBufferSourceNode[] = [];
  private masterAnalyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private meterArrays = new Map<string, { l: Uint8Array<ArrayBuffer>; r: Uint8Array<ArrayBuffer> }>();
  private waveArray: Uint8Array<ArrayBuffer> | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.noiseBuffer = createNoiseBuffer(this.ctx, 2);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.88;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.5;
      this.limiter.knee.value = 3;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.1;

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 512;
      this.masterAnalyser.smoothingTimeConstant = 0.72;
      this.waveArray = new Uint8Array(new ArrayBuffer(this.masterAnalyser.frequencyBinCount));

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getCurrentTime(): number {
    return this.ensureContext().currentTime;
  }

  private createBus(ctx: AudioContext, destination: AudioNode): MixerBus {
    const input = ctx.createGain();
    const fxInput = ctx.createGain();
    const fxOutput = ctx.createGain();
    const panner = ctx.createStereoPanner();
    const fader = ctx.createGain();
    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 256;
    analyserR.fftSize = 256;
    analyserL.smoothingTimeConstant = 0.65;
    analyserR.smoothingTimeConstant = 0.65;

    input.connect(fxInput);
    fxInput.connect(fxOutput);
    fxOutput.connect(panner);
    panner.connect(fader);
    fader.connect(destination);
    fader.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    return {
      input,
      fxInput,
      fxOutput,
      panner,
      fader,
      analyserL,
      analyserR,
      splitter,
      fxNodes: [],
      fxSignature: '',
    };
  }

  public syncMixer(tracks: MixerTrack[], masterVolume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1.5, masterVolume)), ctx.currentTime, 0.015);

    const hasSolo = tracks.some((t) => t.index > 0 && t.solo);

    // Ensure master bus exists first
    if (!this.buses.has('master')) {
      this.buses.set('master', this.createBus(ctx, this.masterGain));
    }
    const masterBus = this.buses.get('master')!;

    for (const track of tracks) {
      let bus = this.buses.get(track.id);
      if (!bus) {
        bus = this.createBus(ctx, track.id === 'master' ? this.masterGain : masterBus.input);
        this.buses.set(track.id, bus);
      }

      const audible =
        track.index === 0
          ? !track.muted
          : hasSolo
            ? track.solo && !track.muted
            : !track.muted;
      const gainVal = audible ? Math.max(0, Math.min(1.5, track.volume)) : 0;
      bus.fader.gain.setTargetAtTime(gainVal, ctx.currentTime, 0.015);
      bus.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, track.pan)), ctx.currentTime, 0.015);

      const sig = JSON.stringify(track.effects);
      if (sig !== bus.fxSignature) {
        bus.fxSignature = sig;
        try {
          bus.fxInput.disconnect();
        } catch {
          // ignore
        }
        bus.fxNodes.forEach((node) => {
          try {
            node.disconnect();
          } catch {
            // ignore
          }
        });
        bus.fxNodes = buildEffectChain(ctx, track.effects, bus.fxInput, bus.fxOutput);
      }
    }
  }

  private getTargetBus(mixerTrackId: string): AudioNode {
    const ctx = this.ensureContext();
    if (!this.buses.has('master') && this.masterGain) {
      this.buses.set('master', this.createBus(ctx, this.masterGain));
    }
    return this.buses.get(mixerTrackId)?.input ?? this.buses.get('master')!.input;
  }

  public triggerNote(
    channel: Channel,
    midiPitch: number,
    velocity: number,
    durationSec: number,
    atTime?: number
  ): void {
    const ctx = this.ensureContext();
    if (!this.noiseBuffer) return;
    const t = atTime ?? ctx.currentTime;
    const dest = this.getTargetBus(channel.mixerTrackId);
    triggerSynthVoice(ctx, dest, this.noiseBuffer, channel, midiPitch, velocity, t, durationSec, false);
  }

  public noteOn(voiceKey: string, channel: Channel, midiPitch: number, velocity = 0.85): void {
    this.noteOff(voiceKey);
    const ctx = this.ensureContext();
    if (!this.noiseBuffer) return;
    const dest = this.getTargetBus(channel.mixerTrackId);
    const voice = triggerSynthVoice(ctx, dest, this.noiseBuffer, channel, midiPitch, velocity, ctx.currentTime, 10, true);
    this.liveVoices.set(voiceKey, voice);
  }

  public noteOff(voiceKey: string): void {
    const v = this.liveVoices.get(voiceKey);
    if (v) {
      v.stop();
      this.liveVoices.delete(voiceKey);
    }
  }

  public releaseAllVoices(): void {
    this.liveVoices.forEach((v) => v.stop());
    this.liveVoices.clear();
  }

  public triggerMetronome(accent: boolean, atTime?: number): void {
    const ctx = this.ensureContext();
    const t = atTime ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
    g.gain.setValueAtTime(accent ? 0.24 : 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g);
    g.connect(this.masterGain ?? ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public async registerAudioBlob(id: string, blob: Blob): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arr = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    this.audioBuffers.set(id, decoded);
    return decoded;
  }

  public hasAudioBuffer(id: string): boolean {
    return this.audioBuffers.has(id);
  }

  public getAudioBuffer(id: string): AudioBuffer | undefined {
    return this.audioBuffers.get(id);
  }

  public scheduleAudioClip(
    assetId: string,
    mixerTrackId: string,
    when: number,
    offsetSec = 0,
    durationSec?: number,
    gain = 1
  ): void {
    const buf = this.audioBuffers.get(assetId);
    if (!buf) return;
    const ctx = this.ensureContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(2, gain));
    src.connect(g);
    g.connect(this.getTargetBus(mixerTrackId));

    const safeOffset = Math.max(0, Math.min(buf.duration - 0.01, offsetSec));
    const maxDur = buf.duration - safeOffset;
    const playDur = durationSec ? Math.min(maxDur, durationSec) : maxDur;
    src.start(Math.max(ctx.currentTime, when), safeOffset, Math.max(0.01, playDur));
    this.activeAudioSources.push(src);
    src.onended = () => {
      this.activeAudioSources = this.activeAudioSources.filter((s) => s !== src);
    };
  }

  public stopScheduledAudioClips(): void {
    this.activeAudioSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    this.activeAudioSources = [];
  }

  public getTrackLevels(trackId: string): [number, number] {
    const bus = this.buses.get(trackId);
    if (!bus) return [0, 0];
    let arrs = this.meterArrays.get(trackId);
    if (!arrs) {
      arrs = {
        l: new Uint8Array(new ArrayBuffer(bus.analyserL.frequencyBinCount)),
        r: new Uint8Array(new ArrayBuffer(bus.analyserR.frequencyBinCount)),
      };
      this.meterArrays.set(trackId, arrs);
    }
    bus.analyserL.getByteTimeDomainData(arrs.l);
    bus.analyserR.getByteTimeDomainData(arrs.r);

    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < arrs.l.length; i++) {
      const vl = Math.abs((arrs.l[i] - 128) / 128);
      const vr = Math.abs((arrs.r[i] - 128) / 128);
      if (vl > peakL) peakL = vl;
      if (vr > peakR) peakR = vr;
    }
    return [Math.min(1, peakL * 1.45), Math.min(1, peakR * 1.45)];
  }

  public getMasterWaveform(): Uint8Array | null {
    if (!this.masterAnalyser || !this.waveArray) return null;
    this.masterAnalyser.getByteTimeDomainData(this.waveArray);
    return this.waveArray;
  }

  // Offline WAV Mixdown Renderer
  public async renderWavMixdown(
    project: ProjectData,
    mode: TransportMode,
    activePatternId: string
  ): Promise<Blob> {
    const stepSec = 60 / project.bpm / 4;
    const barSec = stepSec * 16;

    let totalDurationSec = 4;
    if (mode === 'pattern') {
      const pat = project.patterns.find((p) => p.id === activePatternId) ?? project.patterns[0];
      totalDurationSec = Math.max(2, pat.lengthSteps * stepSec + 1.5);
    } else {
      const maxBar = project.playlistClips.reduce(
        (acc, c) => Math.max(acc, c.startBar + c.lengthBars),
        project.loopRangeBars[1] || 4
      );
      totalDurationSec = Math.max(2, maxBar * barSec + 1.8);
    }

    const sampleRate = 44100;
    const offline = new OfflineAudioContext(2, Math.ceil(totalDurationSec * sampleRate), sampleRate);
    const noiseBuf = createNoiseBuffer(offline, 2);

    const masterOut = offline.createGain();
    masterOut.gain.value = project.masterVolume;
    const limiter = offline.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.ratio.value = 12;
    masterOut.connect(limiter);
    limiter.connect(offline.destination);

    // Build offline mixer buses
    const offlineBuses = new Map<string, GainNode>();
    const hasSoloMixer = project.mixerTracks.some((t) => t.index > 0 && t.solo);

    const masterTrack = project.mixerTracks.find((t) => t.id === 'master');
    const masterIn = offline.createGain();
    const masterFxOut = offline.createGain();
    const masterFader = offline.createGain();
    masterFader.gain.value = masterTrack && !masterTrack.muted ? masterTrack.volume : 0;
    buildEffectChain(offline, masterTrack?.effects ?? [], masterIn, masterFxOut);
    masterFxOut.connect(masterFader);
    masterFader.connect(masterOut);
    offlineBuses.set('master', masterIn);

    for (const mt of project.mixerTracks) {
      if (mt.id === 'master') continue;
      const inNode = offline.createGain();
      const fxOut = offline.createGain();
      const pan = offline.createStereoPanner();
      pan.pan.value = mt.pan;
      const fader = offline.createGain();
      const audible = hasSoloMixer ? mt.solo && !mt.muted : !mt.muted;
      fader.gain.value = audible ? mt.volume : 0;
      buildEffectChain(offline, mt.effects, inNode, fxOut);
      fxOut.connect(pan);
      pan.connect(fader);
      fader.connect(masterIn);
      offlineBuses.set(mt.id, inNode);
    }

    const hasSoloCh = project.channels.some((c) => c.solo);
    const isChannelAudible = (ch: Channel) => (hasSoloCh ? ch.solo && !ch.muted : !ch.muted);

    const schedulePattern = (patId: string, baseTime: number, maxLenBars?: number) => {
      const pat = project.patterns.find((p) => p.id === patId);
      if (!pat) return;
      const limitSteps = maxLenBars ? Math.min(pat.lengthSteps, maxLenBars * 16) : pat.lengthSteps;

      for (const ch of project.channels) {
        if (!isChannelAudible(ch)) continue;
        const dest = offlineBuses.get(ch.mixerTrackId) ?? masterIn;
        const cells = pat.steps[ch.id] ?? [];
        for (let s = 0; s < Math.min(limitSteps, cells.length); s++) {
          const cell = cells[s];
          if (!cell?.active) continue;
          const swingOffset = s % 2 === 1 ? project.swing * stepSec : 0;
          triggerSynthVoice(
            offline,
            dest,
            noiseBuf,
            ch,
            60 + cell.pitchOffset,
            cell.velocity,
            baseTime + s * stepSec + swingOffset,
            stepSec * 0.9,
            false
          );
        }
      }

      for (const note of pat.notes) {
        if (note.startStep >= limitSteps) continue;
        const ch = project.channels.find((c) => c.id === note.channelId);
        if (!ch || !isChannelAudible(ch)) continue;
        const dest = offlineBuses.get(ch.mixerTrackId) ?? masterIn;
        const swingOffset = Math.round(note.startStep) % 2 === 1 ? project.swing * stepSec : 0;
        triggerSynthVoice(
          offline,
          dest,
          noiseBuf,
          ch,
          note.pitch,
          note.velocity,
          baseTime + note.startStep * stepSec + swingOffset,
          Math.max(0.05, note.durationSteps * stepSec),
          false
        );
      }
    };

    if (mode === 'pattern') {
      schedulePattern(activePatternId, 0);
    } else {
      const hasSoloTrack = project.playlistTracks.some((t) => t.solo);
      for (const clip of project.playlistClips) {
        const track = project.playlistTracks.find((t) => t.id === clip.trackId);
        if (!track) continue;
        const trackAudible = hasSoloTrack ? track.solo && !track.muted : !track.muted;
        if (!trackAudible) continue;
        const startT = clip.startBar * barSec;

        if (clip.kind === 'pattern' && clip.patternId) {
          schedulePattern(clip.patternId, startT, clip.lengthBars);
        } else if (clip.kind === 'audio' && clip.audioClipId) {
          const buf = this.audioBuffers.get(clip.audioClipId);
          if (buf) {
            const src = offline.createBufferSource();
            src.buffer = buf;
            const g = offline.createGain();
            g.gain.value = track.volume * (clip.gain ?? 1);
            src.connect(g);
            g.connect(offlineBuses.get(track.mixerTrackId) ?? masterIn);
            src.start(startT, clip.offsetSec ?? 0, Math.min(buf.duration, clip.lengthBars * barSec));
          }
        }
      }
    }

    const rendered = await offline.startRendering();
    return encodeWavFromAudioBuffer(rendered);
  }
}

export const audioEngine = new PulseAudioEngine();
