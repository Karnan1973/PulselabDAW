import type {
  Channel,
  EffectSlot,
  EffectType,
  InstrumentKind,
  MidiNote,
  MixerTrack,
  Pattern,
  PlaylistClip,
  PlaylistTrack,
  ProjectData,
  StepCell,
  SynthParams,
} from '../types/daw';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${octave}`;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlackKey(midi: number): boolean {
  const n = ((midi % 12) + 12) % 12;
  return n === 1 || n === 3 || n === 6 || n === 8 || n === 10;
}

export const SCALES: Record<string, { label: string; root: number; intervals: number[] }> = {
  none: { label: 'None', root: 0, intervals: [] },
  c_minor: { label: 'C Minor', root: 0, intervals: [0, 2, 3, 5, 7, 8, 10] },
  c_major: { label: 'C Major', root: 0, intervals: [0, 2, 4, 5, 7, 9, 11] },
  a_minor: { label: 'A Minor', root: 9, intervals: [0, 2, 3, 5, 7, 8, 10] },
  f_minor: { label: 'F Minor', root: 5, intervals: [0, 2, 3, 5, 7, 8, 10] },
  d_dorian: { label: 'D Dorian', root: 2, intervals: [0, 2, 3, 5, 7, 9, 10] },
  g_major: { label: 'G Major', root: 7, intervals: [0, 2, 4, 5, 7, 9, 11] },
  pent_minor: { label: 'C Minor Pentatonic', root: 0, intervals: [0, 3, 5, 7, 10] },
};

export function isNoteInScale(midi: number, scaleKey: string): boolean {
  const s = SCALES[scaleKey];
  if (!s || s.intervals.length === 0) return true;
  const pitchClass = (((midi - s.root) % 12) + 12) % 12;
  return s.intervals.includes(pitchClass);
}

export const CHORD_STAMPS: Record<string, { label: string; intervals: number[] }> = {
  single: { label: 'Single Note', intervals: [0] },
  major: { label: 'Major', intervals: [0, 4, 7] },
  minor: { label: 'Minor', intervals: [0, 3, 7] },
  maj7: { label: 'Major 7', intervals: [0, 4, 7, 11] },
  min7: { label: 'Minor 7', intervals: [0, 3, 7, 10] },
  sus4: { label: 'Sus 4', intervals: [0, 5, 7] },
  power: { label: 'Power 5', intervals: [0, 7, 12] },
};

export const INSTRUMENT_CATALOG: Array<{
  kind: InstrumentKind;
  name: string;
  category: 'Drums' | 'Synths';
  description: string;
  color: string;
}> = [
  { kind: 'drum-kick', name: 'Kick 808', category: 'Drums', description: 'Punchy sub kick with pitch sweep', color: '#f07b2f' },
  { kind: 'drum-snare', name: 'Snare Tight', category: 'Drums', description: 'Dual-body acoustic/electronic snare', color: '#f43f5e' },
  { kind: 'drum-clap', name: 'Hand Clap', category: 'Drums', description: 'Layered stereo clap burst', color: '#fb7185' },
  { kind: 'drum-hihat', name: 'Closed Hat', category: 'Drums', description: 'Crisp metallic hi-hat', color: '#eab308' },
  { kind: 'drum-openhat', name: 'Open Hat', category: 'Drums', description: 'Shimmering offbeat hat', color: '#f59e0b' },
  { kind: 'drum-rim', name: 'Rimshot', category: 'Drums', description: 'Woody percussive click', color: '#fb923c' },
  { kind: 'drum-tom', name: 'Studio Tom', category: 'Drums', description: 'Tunable melodic tom drum', color: '#f97316' },
  { kind: 'synth-acid', name: 'Acid Bass', category: 'Synths', description: 'Resonant mono-style bass synth', color: '#14b8a6' },
  { kind: 'synth-fm', name: 'FM Keys', category: 'Synths', description: 'Warm electric piano & bell keys', color: '#38bdf8' },
  { kind: 'synth-sub', name: 'Pulse Synth', category: 'Synths', description: 'Dual-osc polyphonic lead synth', color: '#a855f7' },
  { kind: 'synth-pad', name: 'Analog Pad', category: 'Synths', description: 'Lush detuned atmospheric chords', color: '#818cf8' },
];

export function defaultSynthParams(kind: InstrumentKind): SynthParams {
  const base: SynthParams = {
    attack: 0.008,
    decay: 0.25,
    sustain: 0.45,
    release: 0.22,
    osc1Wave: 'sawtooth',
    osc2Wave: 'square',
    osc2Mix: 0.3,
    osc2Detune: 7,
    osc2Octave: 0,
    subMix: 0.25,
    filterType: 'lowpass',
    cutoff: 2400,
    resonance: 2.2,
    filterEnvAmount: 1800,
    fmRatio: 2,
    fmIndex: 120,
    pitch: 0,
    tone: 0.6,
    drive: 0.15,
    lfoRate: 4.5,
    lfoDepth: 0.0,
  };

  switch (kind) {
    case 'drum-kick':
      return { ...base, attack: 0.002, decay: 0.34, sustain: 0, release: 0.08, pitch: 0, tone: 0.45, drive: 0.22 };
    case 'drum-snare':
      return { ...base, attack: 0.002, decay: 0.19, sustain: 0, release: 0.05, pitch: 0, tone: 0.68, drive: 0.15 };
    case 'drum-clap':
      return { ...base, attack: 0.003, decay: 0.21, sustain: 0, release: 0.06, pitch: 0, tone: 0.62, drive: 0.1 };
    case 'drum-hihat':
      return { ...base, attack: 0.001, decay: 0.055, sustain: 0, release: 0.02, pitch: 2, tone: 0.78, drive: 0.05 };
    case 'drum-openhat':
      return { ...base, attack: 0.002, decay: 0.28, sustain: 0, release: 0.09, pitch: 0, tone: 0.74, drive: 0.05 };
    case 'drum-rim':
      return { ...base, attack: 0.001, decay: 0.08, sustain: 0, release: 0.03, pitch: 0, tone: 0.6, drive: 0.12 };
    case 'drum-tom':
      return { ...base, attack: 0.002, decay: 0.26, sustain: 0, release: 0.07, pitch: -2, tone: 0.5, drive: 0.08 };
    case 'synth-acid':
      return {
        ...base,
        osc1Wave: 'sawtooth',
        osc2Wave: 'square',
        osc2Mix: 0.22,
        osc2Detune: 3,
        osc2Octave: -1,
        subMix: 0.48,
        cutoff: 620,
        resonance: 7.5,
        filterEnvAmount: 2400,
        attack: 0.004,
        decay: 0.18,
        sustain: 0.28,
        release: 0.12,
        drive: 0.28,
      };
    case 'synth-fm':
      return {
        ...base,
        osc1Wave: 'sine',
        osc2Wave: 'triangle',
        fmRatio: 2,
        fmIndex: 110,
        cutoff: 4800,
        resonance: 1.1,
        filterEnvAmount: 1400,
        attack: 0.006,
        decay: 0.42,
        sustain: 0.35,
        release: 0.45,
        drive: 0.06,
      };
    case 'synth-pad':
      return {
        ...base,
        osc1Wave: 'sawtooth',
        osc2Wave: 'triangle',
        osc2Mix: 0.6,
        osc2Detune: 14,
        osc2Octave: 0,
        subMix: 0.3,
        cutoff: 1250,
        resonance: 1.6,
        filterEnvAmount: 950,
        attack: 0.28,
        decay: 0.6,
        sustain: 0.72,
        release: 0.95,
        lfoRate: 1.8,
        lfoDepth: 0.22,
        drive: 0.05,
      };
    case 'synth-sub':
    default:
      return {
        ...base,
        osc1Wave: 'sawtooth',
        osc2Wave: 'sawtooth',
        osc2Mix: 0.48,
        osc2Detune: 10,
        osc2Octave: 0,
        subMix: 0.2,
        cutoff: 2900,
        resonance: 3.2,
        filterEnvAmount: 2200,
        attack: 0.008,
        decay: 0.22,
        sustain: 0.42,
        release: 0.24,
        drive: 0.12,
      };
  }
}

export const EFFECT_CATALOG: Record<
  EffectType,
  { name: string; shortName: string; description: string; defaults: Record<string, number | string> }
> = {
  eq3: {
    name: '3-Band Parametric EQ',
    shortName: 'Parametric EQ',
    description: 'Shape lows, mids, and air',
    defaults: { lowGain: 0, midGain: 0, midFreq: 1100, midQ: 1.2, highGain: 0 },
  },
  delay: {
    name: 'Stereo Delay',
    shortName: 'Stereo Delay',
    description: 'Tempo-friendly echo line',
    defaults: { time: 0.36, feedback: 0.38, tone: 3200, mix: 0.28 },
  },
  reverb: {
    name: 'Algorithmic Reverb',
    shortName: 'Hall Reverb',
    description: 'Lush studio room tail',
    defaults: { decay: 2.2, preDelay: 0.02, damping: 4200, mix: 0.26 },
  },
  distortion: {
    name: 'Analog Overdrive',
    shortName: 'Overdrive',
    description: 'Warm saturation & grit',
    defaults: { drive: 0.35, tone: 3600, mix: 0.45 },
  },
  chorus: {
    name: 'Chorus Ensemble',
    shortName: 'Chorus',
    description: 'Wide stereo modulation',
    defaults: { rate: 1.4, depth: 0.45, mix: 0.38 },
  },
  compressor: {
    name: 'Bus Compressor',
    shortName: 'Compressor',
    description: 'Glue dynamics & punch',
    defaults: { threshold: -18, ratio: 4, attack: 0.01, release: 0.18, knee: 8 },
  },
  filter: {
    name: 'Multimode Filter',
    shortName: 'Filter',
    description: 'Sweepable LP/BP/HP filter',
    defaults: { mode: 'lowpass', cutoff: 1800, resonance: 2.5 },
  },
};

export function createEffectSlot(type: EffectType, overrides?: Record<string, number | string>): EffectSlot {
  return {
    id: `fx-${type}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    enabled: true,
    params: { ...EFFECT_CATALOG[type].defaults, ...(overrides || {}) },
  };
}

export function createEmptySteps(length = 16): StepCell[] {
  return Array.from({ length }, () => ({ active: false, velocity: 0.82, pitchOffset: 0 }));
}

function makeSteps(indices: number[], length = 16, velMap?: Record<number, number>): StepCell[] {
  const arr = createEmptySteps(length);
  for (const idx of indices) {
    if (idx >= 0 && idx < length) {
      arr[idx].active = true;
      arr[idx].velocity = velMap?.[idx] ?? 0.84;
    }
  }
  return arr;
}

function n(channelId: string, pitch: number, startStep: number, durationSteps: number, velocity = 0.82): MidiNote {
  return {
    id: `n-${channelId}-${startStep}-${pitch}-${Math.random().toString(36).slice(2, 6)}`,
    channelId,
    pitch,
    startStep,
    durationSteps,
    velocity,
  };
}

export function createMixerTracks(): MixerTrack[] {
  const master: MixerTrack = {
    id: 'master',
    index: 0,
    name: 'Master',
    color: '#f07b2f',
    volume: 0.92,
    pan: 0,
    stereoSep: 0,
    muted: false,
    solo: false,
    effects: [
      createEffectSlot('eq3', { lowGain: 1.5, midGain: -0.5, midFreq: 950, highGain: 1.2 }),
      createEffectSlot('compressor', { threshold: -12, ratio: 3.2, attack: 0.012, release: 0.16, knee: 6 }),
    ],
  };

  const defaults = [
    { name: 'Kick', color: '#f07b2f', volume: 0.94, effects: [createEffectSlot('eq3', { lowGain: 2.5, midGain: -2.0, midFreq: 320, highGain: 1.0 })] },
    { name: 'Snare / Clap', color: '#f43f5e', volume: 0.84, effects: [createEffectSlot('reverb', { decay: 1.15, damping: 5000, mix: 0.18 })] },
    { name: 'Hats / Perc', color: '#eab308', volume: 0.72, effects: [createEffectSlot('eq3', { lowGain: -6, midGain: 0, highGain: 2.5 })] },
    { name: 'Acid Bass', color: '#14b8a6', volume: 0.86, effects: [createEffectSlot('distortion', { drive: 0.25, tone: 2800, mix: 0.35 })] },
    { name: 'FM Keys', color: '#38bdf8', volume: 0.78, effects: [createEffectSlot('chorus', { rate: 1.1, depth: 0.35, mix: 0.28 }), createEffectSlot('reverb', { decay: 2.4, damping: 3800, mix: 0.32 })] },
    { name: 'Lead Synth', color: '#a855f7', volume: 0.74, effects: [createEffectSlot('delay', { time: 0.363, feedback: 0.36, tone: 2900, mix: 0.3 }), createEffectSlot('reverb', { decay: 2.1, damping: 4200, mix: 0.22 })] },
    { name: 'Analog Pad', color: '#818cf8', volume: 0.76, effects: [createEffectSlot('reverb', { decay: 3.4, damping: 3200, mix: 0.45 })] },
    { name: 'Audio Rec', color: '#22c55e', volume: 0.9, effects: [] },
  ];

  const inserts: MixerTrack[] = defaults.map((d, idx) => ({
    id: `insert-${idx + 1}`,
    index: idx + 1,
    name: d.name,
    color: d.color,
    volume: d.volume,
    pan: 0,
    stereoSep: 0,
    muted: false,
    solo: false,
    effects: d.effects,
  }));

  return [master, ...inserts];
}

export function createDemoProject(): ProjectData {
  const channels: Channel[] = [
    { id: 'ch-kick', name: 'Kick 808', color: '#f07b2f', kind: 'drum-kick', volume: 0.95, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-1', synth: defaultSynthParams('drum-kick') },
    { id: 'ch-snare', name: 'Snare Tight', color: '#f43f5e', kind: 'drum-snare', volume: 0.8, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-2', synth: defaultSynthParams('drum-snare') },
    { id: 'ch-hat', name: 'Closed Hat', color: '#eab308', kind: 'drum-hihat', volume: 0.65, pan: 0.14, muted: false, solo: false, mixerTrackId: 'insert-3', synth: defaultSynthParams('drum-hihat') },
    { id: 'ch-ohat', name: 'Open Hat', color: '#f59e0b', kind: 'drum-openhat', volume: 0.56, pan: -0.18, muted: false, solo: false, mixerTrackId: 'insert-3', synth: defaultSynthParams('drum-openhat') },
    { id: 'ch-bass', name: 'Acid Bass', color: '#14b8a6', kind: 'synth-acid', volume: 0.78, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-4', synth: defaultSynthParams('synth-acid') },
    { id: 'ch-keys', name: 'FM Keys', color: '#38bdf8', kind: 'synth-fm', volume: 0.68, pan: -0.08, muted: false, solo: false, mixerTrackId: 'insert-5', synth: defaultSynthParams('synth-fm') },
    { id: 'ch-lead', name: 'Pulse Lead', color: '#a855f7', kind: 'synth-sub', volume: 0.56, pan: 0.12, muted: false, solo: false, mixerTrackId: 'insert-6', synth: defaultSynthParams('synth-sub') },
    { id: 'ch-pad', name: 'Analog Pad', color: '#818cf8', kind: 'synth-pad', volume: 0.58, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-7', synth: defaultSynthParams('synth-pad') },
  ];

  // Pattern 1: Main 32-step groove (2 bars)
  const pat1Notes: MidiNote[] = [
    // Bassline (C minor groove)
    n('ch-bass', 36, 0, 2, 0.92),
    n('ch-bass', 36, 3, 1, 0.72),
    n('ch-bass', 36, 6, 2, 0.85),
    n('ch-bass', 39, 10, 2, 0.84),
    n('ch-bass', 43, 12, 2, 0.78),
    n('ch-bass', 41, 14, 2, 0.82),
    n('ch-bass', 32, 16, 2, 0.92), // Ab
    n('ch-bass', 32, 19, 1, 0.75),
    n('ch-bass', 32, 22, 2, 0.84),
    n('ch-bass', 34, 24, 2, 0.86), // Bb
    n('ch-bass', 34, 27, 1, 0.76),
    n('ch-bass', 39, 30, 2, 0.84),
    // FM Keys chords (Cm9 -> Abmaj7 -> Bb6)
    n('ch-keys', 60, 0, 3, 0.7),
    n('ch-keys', 63, 0, 3, 0.66),
    n('ch-keys', 67, 0, 3, 0.68),
    n('ch-keys', 70, 0, 3, 0.62),
    n('ch-keys', 60, 6, 2, 0.58),
    n('ch-keys', 63, 6, 2, 0.56),
    n('ch-keys', 67, 6, 2, 0.58),
    n('ch-keys', 60, 12, 3, 0.66),
    n('ch-keys', 63, 12, 3, 0.62),
    n('ch-keys', 67, 12, 3, 0.64),
    n('ch-keys', 56, 16, 3, 0.68),
    n('ch-keys', 60, 16, 3, 0.65),
    n('ch-keys', 63, 16, 3, 0.66),
    n('ch-keys', 67, 16, 3, 0.6),
    n('ch-keys', 58, 24, 4, 0.7),
    n('ch-keys', 62, 24, 4, 0.64),
    n('ch-keys', 65, 24, 4, 0.66),
    n('ch-keys', 67, 24, 4, 0.62),
    // Pulse Lead melodic hook
    n('ch-lead', 72, 2, 1.5, 0.62),
    n('ch-lead', 75, 4, 1.5, 0.7),
    n('ch-lead', 74, 8, 2, 0.64),
    n('ch-lead', 72, 11, 1.5, 0.58),
    n('ch-lead', 70, 14, 2, 0.66),
    n('ch-lead', 72, 18, 1.5, 0.64),
    n('ch-lead', 75, 20, 2, 0.72),
    n('ch-lead', 79, 24, 3, 0.76),
    n('ch-lead', 77, 28, 2, 0.68),
    n('ch-lead', 74, 30, 1.5, 0.62),
  ];

  const pat1: Pattern = {
    id: 'pat-1',
    name: 'Main Groove',
    color: '#f07b2f',
    stepsPerBar: 16,
    lengthSteps: 32,
    steps: {
      'ch-kick': makeSteps([0, 4, 8, 12, 16, 20, 24, 28, 30], 32, { 30: 0.62 }),
      'ch-snare': makeSteps([4, 12, 20, 28], 32),
      'ch-hat': makeSteps([0, 2, 4, 6, 8, 10, 12, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 31], 32, {
        0: 0.78, 2: 0.45, 4: 0.8, 6: 0.48, 8: 0.78, 10: 0.44, 12: 0.82, 14: 0.5, 15: 0.36,
        16: 0.78, 18: 0.45, 20: 0.82, 22: 0.48, 24: 0.78, 26: 0.44, 28: 0.84, 30: 0.52, 31: 0.38,
      }),
      'ch-ohat': makeSteps([2, 10, 18, 26], 32, { 2: 0.62, 10: 0.65, 18: 0.6, 26: 0.68 }),
    },
    notes: pat1Notes,
  };

  // Pattern 2: Atmospheric Breakdown (32 steps)
  const pat2: Pattern = {
    id: 'pat-2',
    name: 'Pad Breakdown',
    color: '#818cf8',
    stepsPerBar: 16,
    lengthSteps: 32,
    steps: {
      'ch-hat': makeSteps([0, 4, 8, 12, 16, 20, 24, 28], 32, { 0: 0.42, 4: 0.35, 8: 0.45, 12: 0.35 }),
      'ch-snare': makeSteps([28, 30, 31], 32, { 28: 0.48, 30: 0.62, 31: 0.76 }),
    },
    notes: [
      // Lush pad chords
      n('ch-pad', 48, 0, 15.5, 0.72),
      n('ch-pad', 55, 0, 15.5, 0.64),
      n('ch-pad', 60, 0, 15.5, 0.66),
      n('ch-pad', 63, 0, 15.5, 0.68),
      n('ch-pad', 51, 16, 15.5, 0.7),
      n('ch-pad', 58, 16, 15.5, 0.65),
      n('ch-pad', 62, 16, 15.5, 0.66),
      n('ch-pad', 67, 16, 15.5, 0.64),
      // Sparse FM bell notes
      n('ch-keys', 72, 4, 4, 0.56),
      n('ch-keys', 75, 12, 4, 0.62),
      n('ch-keys', 74, 20, 4, 0.58),
      n('ch-keys', 79, 28, 4, 0.65),
    ],
  };

  // Pattern 3: Energy Drop (32 steps)
  const pat3: Pattern = {
    id: 'pat-3',
    name: 'Peak Drop',
    color: '#14b8a6',
    stepsPerBar: 16,
    lengthSteps: 32,
    steps: {
      'ch-kick': makeSteps([0, 4, 8, 12, 14, 16, 20, 24, 28], 32, { 14: 0.68 }),
      'ch-snare': makeSteps([4, 12, 20, 28, 30], 32, { 30: 0.68 }),
      'ch-hat': makeSteps(Array.from({ length: 32 }, (_, i) => i), 32, Object.fromEntries(Array.from({ length: 32 }, (_, i) => [i, i % 4 === 0 ? 0.78 : i % 2 === 0 ? 0.58 : 0.34]))),
      'ch-ohat': makeSteps([2, 6, 10, 14, 18, 22, 26, 30], 32, { 2: 0.6, 6: 0.55, 10: 0.64, 14: 0.58, 18: 0.62, 22: 0.56, 26: 0.66, 30: 0.72 }),
    },
    notes: [
      ...pat1Notes.map((m) => ({
        ...m,
        id: `d-${m.id}`,
        pitch: m.channelId === 'ch-lead' ? m.pitch + 12 : m.pitch,
      })),
      n('ch-pad', 48, 0, 16, 0.55),
      n('ch-pad', 63, 0, 16, 0.52),
      n('ch-pad', 51, 16, 16, 0.55),
      n('ch-pad', 62, 16, 16, 0.52),
    ],
  };

  const playlistTracks: PlaylistTrack[] = [
    { id: 'tr-1', name: 'Drums & Groove', color: '#f07b2f', volume: 1.0, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-1' },
    { id: 'tr-2', name: 'Breakdown / Pads', color: '#818cf8', volume: 1.0, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-7' },
    { id: 'tr-3', name: 'Drop Arrangement', color: '#14b8a6', volume: 1.0, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-4' },
    { id: 'tr-4', name: 'Vocal / Mic 1', color: '#22c55e', volume: 1.0, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-8' },
    { id: 'tr-5', name: 'Guitar / Live 2', color: '#38bdf8', volume: 1.0, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-8' },
  ];

  const playlistClips: PlaylistClip[] = [
    { id: 'clip-1', trackId: 'tr-1', kind: 'pattern', patternId: 'pat-1', name: 'Main Groove', color: '#f07b2f', startBar: 0, lengthBars: 2 },
    { id: 'clip-2', trackId: 'tr-1', kind: 'pattern', patternId: 'pat-1', name: 'Main Groove', color: '#f07b2f', startBar: 2, lengthBars: 2 },
    { id: 'clip-3', trackId: 'tr-2', kind: 'pattern', patternId: 'pat-2', name: 'Pad Breakdown', color: '#818cf8', startBar: 4, lengthBars: 2 },
    { id: 'clip-4', trackId: 'tr-2', kind: 'pattern', patternId: 'pat-2', name: 'Pad Breakdown', color: '#818cf8', startBar: 6, lengthBars: 2 },
    { id: 'clip-5', trackId: 'tr-3', kind: 'pattern', patternId: 'pat-3', name: 'Peak Drop', color: '#14b8a6', startBar: 8, lengthBars: 2 },
    { id: 'clip-6', trackId: 'tr-3', kind: 'pattern', patternId: 'pat-3', name: 'Peak Drop', color: '#14b8a6', startBar: 10, lengthBars: 2 },
  ];

  return {
    name: 'Midnight Groove',
    bpm: 124,
    swing: 0.08,
    timeSignature: [4, 4],
    loopEnabled: true,
    loopRangeBars: [0, 12],
    metronomeEnabled: false,
    channels,
    patterns: [pat1, pat2, pat3],
    playlistTracks,
    playlistClips,
    mixerTracks: createMixerTracks(),
    audioClips: [],
    totalBars: 16,
    masterVolume: 0.88,
    updatedAt: Date.now(),
  };
}

export function createTemplateProject(template: 'trap' | 'lofi' | 'blank'): ProjectData {
  if (template === 'blank') {
    const channels: Channel[] = [
      { id: 'ch-kick', name: 'Kick 808', color: '#f07b2f', kind: 'drum-kick', volume: 0.92, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-1', synth: defaultSynthParams('drum-kick') },
      { id: 'ch-snare', name: 'Snare Tight', color: '#f43f5e', kind: 'drum-snare', volume: 0.8, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-2', synth: defaultSynthParams('drum-snare') },
      { id: 'ch-hat', name: 'Closed Hat', color: '#eab308', kind: 'drum-hihat', volume: 0.65, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-3', synth: defaultSynthParams('drum-hihat') },
      { id: 'ch-keys', name: 'FM Keys', color: '#38bdf8', kind: 'synth-fm', volume: 0.72, pan: 0, muted: false, solo: false, mixerTrackId: 'insert-5', synth: defaultSynthParams('synth-fm') },
    ];
    return {
      name: 'Untitled Project',
      bpm: 120,
      swing: 0,
      timeSignature: [4, 4],
      loopEnabled: true,
      loopRangeBars: [0, 4],
      metronomeEnabled: false,
      channels,
      patterns: [
        { id: 'pat-1', name: 'Pattern 1', color: '#f07b2f', stepsPerBar: 16, lengthSteps: 16, steps: {}, notes: [] },
      ],
      playlistTracks: [
        { id: 'tr-1', name: 'Pattern Track 1', color: '#f07b2f', volume: 1, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-1' },
        { id: 'tr-2', name: 'Pattern Track 2', color: '#38bdf8', volume: 1, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-5' },
        { id: 'tr-3', name: 'Audio Recording', color: '#22c55e', volume: 1, pan: 0, muted: false, solo: false, armed: false, mixerTrackId: 'insert-8' },
      ],
      playlistClips: [],
      mixerTracks: createMixerTracks(),
      audioClips: [],
      totalBars: 16,
      masterVolume: 0.88,
      updatedAt: Date.now(),
    };
  }

  if (template === 'trap') {
    const p = createDemoProject();
    p.name = 'Night Drive Trap';
    p.bpm = 140;
    p.swing = 0.04;
    p.patterns[0].name = 'Trap 808 Bounce';
    p.patterns[0].steps = {
      'ch-kick': makeSteps([0, 6, 11, 16, 22, 26], 32),
      'ch-snare': makeSteps([8, 24], 32),
      'ch-hat': makeSteps([0, 2, 4, 6, 7, 8, 9, 10, 12, 14, 15, 16, 18, 20, 22, 24, 25, 26, 27, 28, 30], 32, { 7: 0.4, 9: 0.42, 15: 0.38, 25: 0.44, 27: 0.38 }),
      'ch-ohat': makeSteps([4, 20], 32),
    };
    p.patterns[0].notes = [
      n('ch-bass', 36, 0, 5, 0.96),
      n('ch-bass', 36, 6, 4, 0.9),
      n('ch-bass', 39, 11, 4, 0.92),
      n('ch-bass', 36, 16, 5, 0.96),
      n('ch-bass', 32, 22, 3, 0.92),
      n('ch-bass', 31, 26, 5, 0.95),
      n('ch-keys', 60, 0, 8, 0.58),
      n('ch-keys', 63, 0, 8, 0.56),
      n('ch-keys', 67, 0, 8, 0.58),
      n('ch-keys', 56, 16, 8, 0.58),
      n('ch-keys', 60, 16, 8, 0.56),
      n('ch-keys', 62, 16, 8, 0.54),
      n('ch-lead', 72, 2, 2, 0.52),
      n('ch-lead', 79, 6, 2, 0.56),
      n('ch-lead', 75, 12, 2, 0.5),
      n('ch-lead', 74, 18, 2, 0.54),
      n('ch-lead', 72, 24, 3, 0.6),
    ];
    p.playlistClips[0].name = 'Trap 808 Bounce';
    p.playlistClips[1].name = 'Trap 808 Bounce';
    return p;
  }

  // lofi
  const p = createDemoProject();
  p.name = 'Rainy Tape Lo-Fi';
  p.bpm = 84;
  p.swing = 0.24;
  p.patterns[0].name = 'Dusty Rhymes';
  p.patterns[0].steps = {
    'ch-kick': makeSteps([0, 7, 10, 16, 23, 26], 32, { 7: 0.55, 23: 0.6 }),
    'ch-snare': makeSteps([4, 12, 20, 28], 32, { 4: 0.68, 12: 0.72, 20: 0.65, 28: 0.72 }),
    'ch-hat': makeSteps([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30], 32, { 0: 0.55, 2: 0.35, 4: 0.5, 6: 0.38, 8: 0.52, 10: 0.36, 12: 0.5, 14: 0.4 }),
    'ch-ohat': makeSteps([14, 30], 32, { 14: 0.42, 30: 0.45 }),
  };
  p.patterns[0].notes = [
    n('ch-keys', 53, 0, 7, 0.68), // Fmaj9
    n('ch-keys', 57, 0, 7, 0.62),
    n('ch-keys', 60, 0, 7, 0.64),
    n('ch-keys', 64, 0, 7, 0.58),
    n('ch-keys', 67, 0, 7, 0.54),
    n('ch-keys', 52, 8, 7, 0.65), // Em7
    n('ch-keys', 55, 8, 7, 0.6),
    n('ch-keys', 59, 8, 7, 0.62),
    n('ch-keys', 62, 8, 7, 0.58),
    n('ch-keys', 50, 16, 7, 0.68), // Dm9
    n('ch-keys', 53, 16, 7, 0.62),
    n('ch-keys', 57, 16, 7, 0.64),
    n('ch-keys', 60, 16, 7, 0.58),
    n('ch-keys', 48, 24, 7, 0.68), // Cmaj7
    n('ch-keys', 52, 24, 7, 0.6),
    n('ch-keys', 55, 24, 7, 0.62),
    n('ch-keys', 59, 24, 7, 0.56),
    n('ch-bass', 41, 0, 6, 0.78),
    n('ch-bass', 40, 8, 6, 0.76),
    n('ch-bass', 38, 16, 6, 0.78),
    n('ch-bass', 36, 24, 6, 0.78),
  ];
  p.playlistClips[0].name = 'Dusty Rhymes';
  p.playlistClips[1].name = 'Dusty Rhymes';
  return p;
}
