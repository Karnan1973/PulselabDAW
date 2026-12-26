export type WorkspaceView = 'rack' | 'piano' | 'playlist' | 'mixer';

export type TransportMode = 'pattern' | 'song';

export type InstrumentKind =
  | 'drum-kick'
  | 'drum-snare'
  | 'drum-clap'
  | 'drum-hihat'
  | 'drum-openhat'
  | 'drum-rim'
  | 'drum-tom'
  | 'synth-sub'
  | 'synth-fm'
  | 'synth-acid'
  | 'synth-pad';

export type OscWave = 'sine' | 'triangle' | 'sawtooth' | 'square';
export type FilterKind = 'lowpass' | 'bandpass' | 'highpass';

export interface SynthParams {
  // Common envelope
  attack: number; // seconds
  decay: number; // seconds
  sustain: number; // 0..1
  release: number; // seconds
  // Oscillators
  osc1Wave: OscWave;
  osc2Wave: OscWave;
  osc2Mix: number; // 0..1
  osc2Detune: number; // cents
  osc2Octave: number; // -2..2
  subMix: number; // 0..1
  // Filter
  filterType: FilterKind;
  cutoff: number; // Hz 60..18000
  resonance: number; // Q 0.5..20
  filterEnvAmount: number; // Hz offset -6000..10000
  // FM / Acid / Drum specifics
  fmRatio: number;
  fmIndex: number;
  pitch: number; // semitones offset -12..12 (or drum pitch)
  tone: number; // 0..1
  drive: number; // 0..1
  lfoRate: number; // Hz
  lfoDepth: number; // 0..1
}

export interface Channel {
  id: string;
  name: string;
  color: string;
  kind: InstrumentKind;
  volume: number; // 0..1.25 (1.0 = 0dB)
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  mixerTrackId: string; // 'master' or 'insert-1'..'insert-8'
  synth: SynthParams;
}

export interface StepCell {
  active: boolean;
  velocity: number; // 0..1
  pitchOffset: number; // semitones from C4
}

export interface MidiNote {
  id: string;
  channelId: string;
  pitch: number; // MIDI note number (36 = C2 .. 84 = C6)
  startStep: number; // float in 16th-note steps (0, 0.5, 1, 2.25...)
  durationSteps: number; // float in 16th-note steps
  velocity: number; // 0..1
}

export interface Pattern {
  id: string;
  name: string;
  color: string;
  stepsPerBar: number; // 16
  lengthSteps: number; // 16, 32, 64
  steps: Record<string, StepCell[]>; // channelId -> step cells
  notes: MidiNote[]; // piano roll MIDI notes
}

export interface AudioClipAsset {
  id: string;
  name: string;
  durationSec: number;
  sampleRate: number;
  peaks: number[]; // normalized 0..1 waveform preview peaks
  sourceUrl?: string; // blob URL (ephemeral)
  createdAt: number;
}

export interface PlaylistTrack {
  id: string;
  name: string;
  color: string;
  volume: number; // 0..1.25
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  armed: boolean; // armed for audio mic recording
  mixerTrackId: string;
}

export interface PlaylistClip {
  id: string;
  trackId: string;
  kind: 'pattern' | 'audio';
  patternId?: string;
  audioClipId?: string;
  name: string;
  color: string;
  startBar: number; // float in bars (0-indexed)
  lengthBars: number; // float in bars
  offsetSec?: number; // start offset for audio clips
  gain?: number; // clip gain multiplier
}

export type EffectType =
  | 'eq3'
  | 'delay'
  | 'reverb'
  | 'distortion'
  | 'chorus'
  | 'compressor'
  | 'filter';

export interface EffectSlot {
  id: string;
  type: EffectType;
  enabled: boolean;
  params: Record<string, number | string>;
}

export interface MixerTrack {
  id: string;
  index: number; // 0 = Master, 1..8 = Inserts
  name: string;
  color: string;
  volume: number; // 0..1.25
  pan: number; // -1..1
  stereoSep: number; // -1..1
  muted: boolean;
  solo: boolean;
  effects: EffectSlot[];
}

export interface ProjectData {
  name: string;
  bpm: number;
  swing: number; // 0..0.75
  timeSignature: [number, number];
  loopEnabled: boolean;
  loopRangeBars: [number, number];
  metronomeEnabled: boolean;
  channels: Channel[];
  patterns: Pattern[];
  playlistTracks: PlaylistTrack[];
  playlistClips: PlaylistClip[];
  mixerTracks: MixerTrack[];
  audioClips: AudioClipAsset[];
  totalBars: number;
  masterVolume: number;
  updatedAt: number;
}

export interface PlayheadState {
  isPlaying: boolean;
  isRecording: boolean;
  currentStep: number; // 0..patternLength in pattern mode, or continuous song 16th steps in song mode
  currentBar: number; // continuous bar position
}

export const CHANNEL_COLORS = [
  '#f07b2f', // Studio Amber
  '#f43f5e', // Coral Rose
  '#eab308', // Warm Gold
  '#14b8a6', // Teal
  '#38bdf8', // Sky Blue
  '#818cf8', // Indigo
  '#a855f7', // Violet
  '#22c55e', // Emerald
];
