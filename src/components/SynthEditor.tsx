import React from 'react';
import { X, RotateCcw } from 'lucide-react';
import type { Channel, FilterKind, OscWave, SynthParams } from '../types/daw';
import { defaultSynthParams, isBlackKey, midiToNoteName } from '../audio/presets';
import { Knob } from './Knob';

interface SynthEditorProps {
  channel: Channel;
  onUpdateSynth: (channelId: string, patch: Partial<SynthParams>) => void;
  onClose: () => void;
  onNoteOn: (key: string, channelId: string, pitch: number, velocity?: number) => void;
  onNoteOff: (key: string) => void;
}

const PREVIEW_KEYS = Array.from({ length: 18 }, (_, i) => 48 + i); // C3..F4

export const SynthEditor: React.FC<SynthEditorProps> = ({
  channel,
  onUpdateSynth,
  onClose,
  onNoteOn,
  onNoteOff,
}) => {
  const s = channel.synth;
  const isDrum = channel.kind.startsWith('drum-');

  const set = (patch: Partial<SynthParams>) => onUpdateSynth(channel.id, patch);

  return (
    <div className="h-[228px] shrink-0 bg-[#171a20] border-t border-[#2b323e] flex flex-col z-20 shadow-[0_-8px_24px_rgba(0,0,0,0.45)]">
      {/* Header */}
      <div className="h-9 px-4 bg-[#1c2028] border-b border-[#282e39] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-4 rounded-sm" style={{ backgroundColor: channel.color }} />
          <span className="text-xs font-semibold text-[#f1f5f9]">{channel.name}</span>
          <span className="text-[10px] font-mono text-[#7c8798] uppercase tracking-wider">
            {channel.kind.replace('-', ' ')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onUpdateSynth(channel.id, defaultSynthParams(channel.kind))}
            className="px-2 py-1 rounded text-[11px] text-[#98a2b3] hover:text-white hover:bg-[#282f3c] flex items-center gap-1"
            title="Reset synth parameters to default"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded text-[#8490a2] hover:text-white hover:bg-[#282f3c]"
            title="Close Synth Panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Controls Body */}
      <div className="flex-1 flex items-center justify-between gap-4 px-5 py-3 overflow-x-auto">
        {isDrum ? (
          <div className="flex items-center gap-6">
            <div className="flex flex-col gap-1.5 pr-5 border-r border-[#272d38]">
              <span className="text-[10px] font-semibold text-[#788396] uppercase tracking-wider">
                Drum Voice
              </span>
              <div className="flex items-center gap-4">
                <Knob
                  value={s.pitch}
                  min={-12}
                  max={12}
                  defaultValue={0}
                  size={44}
                  bipolar
                  label="Pitch"
                  color={channel.color}
                  formatValue={(v) => `${v > 0 ? '+' : ''}${Math.round(v)} st`}
                  onChange={(v) => set({ pitch: v })}
                />
                <Knob
                  value={s.decay}
                  min={0.03}
                  max={0.85}
                  defaultValue={defaultSynthParams(channel.kind).decay}
                  size={44}
                  label="Decay"
                  color="#38bdf8"
                  formatValue={(v) => `${Math.round(v * 1000)}ms`}
                  onChange={(v) => set({ decay: v })}
                />
                <Knob
                  value={s.tone}
                  min={0.05}
                  max={1}
                  defaultValue={defaultSynthParams(channel.kind).tone}
                  size={44}
                  label="Tone"
                  color="#eab308"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => set({ tone: v })}
                />
                <Knob
                  value={s.drive}
                  min={0}
                  max={1}
                  defaultValue={defaultSynthParams(channel.kind).drive}
                  size={44}
                  label="Drive"
                  color="#f43f5e"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => set({ drive: v })}
                />
              </div>
            </div>
            <button
              onPointerDown={() => onNoteOn('synth-test', channel.id, 60, 0.92)}
              onPointerUp={() => onNoteOff('synth-test')}
              className="h-12 px-5 rounded-md border border-[#3a4354] bg-[#242a35] hover:bg-[#2d3544] active:scale-95 text-xs font-semibold text-white transition-all"
            >
              Trigger Pad
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-5 shrink-0">
            {/* Oscillators */}
            <div className="flex flex-col gap-1.5 pr-4 border-r border-[#272d38]">
              <span className="text-[10px] font-semibold text-[#788396] uppercase tracking-wider">
                Oscillators
              </span>
              <div className="flex items-center gap-3">
                <div className="flex flex-col gap-1">
                  <select
                    value={s.osc1Wave}
                    onChange={(e) => set({ osc1Wave: e.target.value as OscWave })}
                    className="h-6 bg-[#111419] border border-[#2c3340] rounded px-1.5 text-[10px] text-[#e2e8f0]"
                  >
                    <option value="sawtooth" className="bg-[#1a1d23]">Saw</option>
                    <option value="square" className="bg-[#1a1d23]">Square</option>
                    <option value="triangle" className="bg-[#1a1d23]">Tri</option>
                    <option value="sine" className="bg-[#1a1d23]">Sine</option>
                  </select>
                  <select
                    value={s.osc2Wave}
                    onChange={(e) => set({ osc2Wave: e.target.value as OscWave })}
                    className="h-6 bg-[#111419] border border-[#2c3340] rounded px-1.5 text-[10px] text-[#cbd3df]"
                  >
                    <option value="sawtooth" className="bg-[#1a1d23]">Osc2: Saw</option>
                    <option value="square" className="bg-[#1a1d23]">Osc2: Sqr</option>
                    <option value="triangle" className="bg-[#1a1d23]">Osc2: Tri</option>
                    <option value="sine" className="bg-[#1a1d23]">Osc2: Sin</option>
                  </select>
                </div>
                {channel.kind === 'synth-fm' ? (
                  <>
                    <Knob
                      value={s.fmRatio}
                      min={0.5}
                      max={8}
                      defaultValue={2}
                      size={38}
                      label="Ratio"
                      color="#38bdf8"
                      formatValue={(v) => `${v.toFixed(1)}x`}
                      onChange={(v) => set({ fmRatio: v })}
                    />
                    <Knob
                      value={s.fmIndex}
                      min={0}
                      max={400}
                      defaultValue={110}
                      size={38}
                      label="FM Amt"
                      color="#38bdf8"
                      formatValue={(v) => `${Math.round(v)}`}
                      onChange={(v) => set({ fmIndex: v })}
                    />
                  </>
                ) : (
                  <>
                    <Knob
                      value={s.osc2Mix}
                      min={0}
                      max={1}
                      defaultValue={0.3}
                      size={38}
                      label="Osc2"
                      color="#38bdf8"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => set({ osc2Mix: v })}
                    />
                    <Knob
                      value={s.osc2Detune}
                      min={0}
                      max={35}
                      defaultValue={7}
                      size={38}
                      label="Detune"
                      color="#38bdf8"
                      formatValue={(v) => `${Math.round(v)}ct`}
                      onChange={(v) => set({ osc2Detune: v })}
                    />
                    <Knob
                      value={s.subMix}
                      min={0}
                      max={1}
                      defaultValue={0.25}
                      size={38}
                      label="Sub"
                      color="#14b8a6"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => set({ subMix: v })}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Filter */}
            <div className="flex flex-col gap-1.5 pr-4 border-r border-[#272d38]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-[#788396] uppercase tracking-wider">Filter</span>
                <select
                  value={s.filterType}
                  onChange={(e) => set({ filterType: e.target.value as FilterKind })}
                  className="bg-[#111419] border border-[#2c3340] rounded px-1 text-[9px] text-[#cbd3df]"
                >
                  <option value="lowpass" className="bg-[#1a1d23]">LP</option>
                  <option value="bandpass" className="bg-[#1a1d23]">BP</option>
                  <option value="highpass" className="bg-[#1a1d23]">HP</option>
                </select>
              </div>
              <div className="flex items-center gap-3">
                <Knob
                  value={s.cutoff}
                  min={80}
                  max={14000}
                  defaultValue={2400}
                  size={40}
                  label="Cutoff"
                  color={channel.color}
                  formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
                  onChange={(v) => set({ cutoff: v })}
                />
                <Knob
                  value={s.resonance}
                  min={0.5}
                  max={16}
                  defaultValue={2.2}
                  size={40}
                  label="Reso"
                  color="#eab308"
                  formatValue={(v) => `${v.toFixed(1)}`}
                  onChange={(v) => set({ resonance: v })}
                />
                <Knob
                  value={s.filterEnvAmount}
                  min={-2000}
                  max={6000}
                  defaultValue={1800}
                  size={40}
                  bipolar
                  label="Env Amt"
                  color="#eab308"
                  formatValue={(v) => `${Math.round(v)}`}
                  onChange={(v) => set({ filterEnvAmount: v })}
                />
              </div>
            </div>

            {/* ADSR Envelope */}
            <div className="flex flex-col gap-1.5 pr-4 border-r border-[#272d38]">
              <span className="text-[10px] font-semibold text-[#788396] uppercase tracking-wider">Envelope</span>
              <div className="flex items-center gap-2.5">
                <Knob
                  value={s.attack}
                  min={0.002}
                  max={1.2}
                  defaultValue={0.008}
                  size={36}
                  label="A"
                  color="#22c55e"
                  formatValue={(v) => `${Math.round(v * 1000)}ms`}
                  onChange={(v) => set({ attack: v })}
                />
                <Knob
                  value={s.decay}
                  min={0.03}
                  max={1.5}
                  defaultValue={0.25}
                  size={36}
                  label="D"
                  color="#22c55e"
                  formatValue={(v) => `${Math.round(v * 1000)}ms`}
                  onChange={(v) => set({ decay: v })}
                />
                <Knob
                  value={s.sustain}
                  min={0}
                  max={1}
                  defaultValue={0.45}
                  size={36}
                  label="S"
                  color="#22c55e"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => set({ sustain: v })}
                />
                <Knob
                  value={s.release}
                  min={0.03}
                  max={2.0}
                  defaultValue={0.22}
                  size={36}
                  label="R"
                  color="#22c55e"
                  formatValue={(v) => `${Math.round(v * 1000)}ms`}
                  onChange={(v) => set({ release: v })}
                />
              </div>
            </div>

            {/* Drive / LFO */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-semibold text-[#788396] uppercase tracking-wider">Mod</span>
              <div className="flex items-center gap-2.5">
                <Knob
                  value={s.drive}
                  min={0}
                  max={1}
                  defaultValue={0.12}
                  size={36}
                  label="Drive"
                  color="#f43f5e"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => set({ drive: v })}
                />
                <Knob
                  value={s.lfoRate}
                  min={0.2}
                  max={12}
                  defaultValue={4.5}
                  size={36}
                  label="LFO Hz"
                  color="#a855f7"
                  formatValue={(v) => `${v.toFixed(1)}`}
                  onChange={(v) => set({ lfoRate: v })}
                />
                <Knob
                  value={s.lfoDepth}
                  min={0}
                  max={1}
                  defaultValue={0}
                  size={36}
                  label="LFO Amt"
                  color="#a855f7"
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => set({ lfoDepth: v })}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Mini Audition Keyboard Strip */}
      <div className="h-[46px] shrink-0 bg-[#111318] border-t border-[#242934] flex px-2 py-1 gap-[2px] overflow-hidden">
        {PREVIEW_KEYS.map((midi) => {
          const black = isBlackKey(midi);
          return (
            <button
              key={midi}
              onPointerDown={() => onNoteOn(`strip-${midi}`, channel.id, midi, 0.85)}
              onPointerUp={() => onNoteOff(`strip-${midi}`)}
              onPointerLeave={() => onNoteOff(`strip-${midi}`)}
              className={`flex-1 rounded-b-[3px] flex items-end justify-center pb-1 text-[9px] font-mono transition-colors ${
                black
                  ? 'bg-[#1c2129] hover:bg-[#f07b2f] text-[#7c8798] hover:text-[#111316] border border-[#2b3240] h-[82%]'
                  : 'bg-[#d8e0eb] hover:bg-[#ffb37c] text-[#3a4250] border border-[#a9b3c4] h-full'
              }`}
              title={`Play ${midiToNoteName(midi)}`}
            >
              {midi % 12 === 0 ? midiToNoteName(midi) : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
};
