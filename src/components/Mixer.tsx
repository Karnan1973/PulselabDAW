import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Power,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import type { EffectSlot, EffectType, MixerTrack } from '../types/daw';
import { EFFECT_CATALOG } from '../audio/presets';
import { audioEngine } from '../audio/engine';
import { Knob } from './Knob';

interface MixerProps {
  tracks: MixerTrack[];
  selectedTrackId: string;
  onSelectTrack: (id: string) => void;
  onUpdateTrack: (id: string, patch: Partial<MixerTrack>) => void;
  onAddEffect: (trackId: string, type: EffectType) => void;
  onUpdateEffect: (trackId: string, effectId: string, patch: Partial<EffectSlot>) => void;
  onRemoveEffect: (trackId: string, effectId: string) => void;
  onMoveEffect: (trackId: string, effectId: string, direction: -1 | 1) => void;
}

function gainToDb(gain: number): string {
  if (gain <= 0.001) return '-∞';
  const db = 20 * Math.log10(gain);
  return `${db > 0 ? '+' : ''}${db.toFixed(1)}`;
}

// Mini SVG frequency response curve for 3-Band EQ
const EqCurve: React.FC<{ low: number; mid: number; midFreq: number; high: number }> = ({
  low,
  mid,
  midFreq,
  high,
}) => {
  const w = 260;
  const h = 58;
  const midX = ((Math.log10(Math.max(100, Math.min(8000, midFreq))) - 2) / 1.9) * w;
  const yLow = h / 2 - (low / 14) * (h * 0.42);
  const yMid = h / 2 - (mid / 14) * (h * 0.42);
  const yHigh = h / 2 - (high / 14) * (h * 0.42);

  const path = `M 0 ${yLow} C ${w * 0.18} ${yLow}, ${Math.max(10, midX - 45)} ${yMid}, ${midX} ${yMid} C ${Math.min(w - 10, midX + 45)} ${yMid}, ${w * 0.82} ${yHigh}, ${w} ${yHigh}`;

  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} className="bg-[#0e1014] rounded border border-[#242934] mb-2.5">
      <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke="#232833" strokeDasharray="3 3" />
      <line x1={w * 0.25} y1={0} x2={w * 0.25} y2={h} stroke="#1a1f27" />
      <line x1={w * 0.5} y1={0} x2={w * 0.5} y2={h} stroke="#1a1f27" />
      <line x1={w * 0.75} y1={0} x2={w * 0.75} y2={h} stroke="#1a1f27" />
      <path d={`${path} L ${w} ${h} L 0 ${h} Z`} fill="rgba(240, 123, 47, 0.12)" />
      <path d={path} fill="none" stroke="#f07b2f" strokeWidth={2} />
      <circle cx={14} cy={yLow} r={3} fill="#f07b2f" />
      <circle cx={Math.max(12, Math.min(w - 12, midX))} cy={yMid} r={3} fill="#38bdf8" />
      <circle cx={w - 14} cy={yHigh} r={3} fill="#22c55e" />
    </svg>
  );
};

export const Mixer: React.FC<MixerProps> = ({
  tracks,
  selectedTrackId,
  onSelectTrack,
  onUpdateTrack,
  onAddEffect,
  onUpdateEffect,
  onRemoveEffect,
  onMoveEffect,
}) => {
  const [levels, setLevels] = useState<Record<string, [number, number]>>({});
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  // Smooth VU meter polling via requestAnimationFrame
  useEffect(() => {
    let raf = 0;
    const prev: Record<string, [number, number]> = {};
    const tick = () => {
      const next: Record<string, [number, number]> = {};
      for (const tr of tracks) {
        const [rawL, rawR] = audioEngine.getTrackLevels(tr.id);
        const [pL, pR] = prev[tr.id] ?? [0, 0];
        const sL = rawL > pL ? rawL : Math.max(0, pL * 0.88 - 0.008);
        const sR = rawR > pR ? rawR : Math.max(0, pR * 0.88 - 0.008);
        next[tr.id] = [sL, sR];
        prev[tr.id] = [sL, sR];
      }
      setLevels(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [tracks]);

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) ?? tracks[0];
  const hasSolo = tracks.some((t) => t.index > 0 && t.solo);

  const updateParam = (fx: EffectSlot, key: string, val: number | string) => {
    onUpdateEffect(selectedTrack.id, fx.id, {
      params: { ...fx.params, [key]: val },
    });
  };

  return (
    <div className="flex-1 flex bg-[#14171b] overflow-hidden">
      {/* Mixer Channel Strips Area */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-4 flex items-stretch gap-2">
        {tracks.map((tr) => {
          const isSelected = tr.id === selectedTrack.id;
          const isMaster = tr.index === 0;
          const [lvlL, lvlR] = levels[tr.id] ?? [0, 0];
          const isAudible = isMaster ? !tr.muted : hasSolo ? tr.solo && !tr.muted : !tr.muted;
          const activeFxCount = tr.effects.filter((e) => e.enabled).length;

          return (
            <div
              key={tr.id}
              onClick={() => onSelectTrack(tr.id)}
              className={`w-[86px] shrink-0 rounded-md border flex flex-col justify-between p-2 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#21262f] border-[#4c566b]'
                  : isMaster
                    ? 'bg-[#1b1f26] border-[#3a3029]'
                    : 'bg-[#181b21] border-[#252a33] hover:border-[#353d4b]'
              } ${!isAudible ? 'opacity-60' : ''}`}
            >
              {/* Strip Header */}
              <div className="text-center mb-2">
                <div
                  className="h-1.5 rounded-full mb-1.5"
                  style={{ backgroundColor: tr.color }}
                />
                <div className="font-mono text-[10px] text-[#788396]">
                  {isMaster ? 'MST' : tr.index.toString().padStart(2, '0')}
                </div>
                <div className="text-[11px] font-medium text-[#e2e8f0] truncate mt-0.5">
                  {tr.name}
                </div>
              </div>

              {/* Pan Knob */}
              <div className="flex justify-center mb-2" onClick={(e) => e.stopPropagation()}>
                <Knob
                  value={tr.pan}
                  min={-1}
                  max={1}
                  defaultValue={0}
                  size={30}
                  bipolar
                  label="Pan"
                  color="#38bdf8"
                  formatValue={(v) => (Math.abs(v) < 0.04 ? 'C' : v < 0 ? `${Math.round(-v * 100)}L` : `${Math.round(v * 100)}R`)}
                  onChange={(pan) => onUpdateTrack(tr.id, { pan })}
                />
              </div>

              {/* Mute / Solo Buttons */}
              <div className="flex justify-center gap-1 mb-2.5" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => onUpdateTrack(tr.id, { muted: !tr.muted })}
                  className={`w-6 h-5 rounded-sm border text-[9px] font-bold transition-colors ${
                    tr.muted
                      ? 'bg-[#13161b] border-[#313845] text-[#555f70]'
                      : 'bg-[#22c55e]/20 border-[#22c55e]/70 text-[#22c55e]'
                  }`}
                  title="Mute"
                >
                  M
                </button>
                {!isMaster && (
                  <button
                    onClick={() => onUpdateTrack(tr.id, { solo: !tr.solo })}
                    className={`w-6 h-5 rounded-sm border text-[9px] font-bold transition-colors ${
                      tr.solo
                        ? 'bg-[#eab308]/25 border-[#eab308] text-[#eab308]'
                        : 'bg-[#13161b] border-[#2d3340] text-[#6d7789] hover:text-white'
                    }`}
                    title="Solo"
                  >
                    S
                  </button>
                )}
              </div>

              {/* Stereo VU Meter + Vertical Fader */}
              <div className="flex-1 flex items-stretch justify-center gap-2 min-h-[160px] my-1">
                {/* Stereo VU bars */}
                <div className="flex gap-[3px] h-full py-1">
                  {[lvlL, lvlR].map((lvl, idx) => {
                    const pct = Math.min(100, Math.round(lvl * 100));
                    return (
                      <div
                        key={idx}
                        className="w-[6px] h-full bg-[#0c0e12] rounded-sm overflow-hidden flex flex-col justify-end border border-[#222731]"
                      >
                        <div
                          className="w-full transition-all duration-75"
                          style={{
                            height: `${pct}%`,
                            background:
                              pct > 88
                                ? 'linear-gradient(to top, #22c55e 0%, #eab308 65%, #f43f5e 95%)'
                                : pct > 62
                                  ? 'linear-gradient(to top, #22c55e 0%, #eab308 90%)'
                                  : '#22c55e',
                          }}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Vertical Hardware Fader */}
                <div className="relative h-full flex items-center" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="range"
                    min={0}
                    max={1.25}
                    step={0.01}
                    value={tr.volume}
                    onChange={(e) => onUpdateTrack(tr.id, { volume: Number(e.target.value) })}
                    onDoubleClick={() => onUpdateTrack(tr.id, { volume: 0.9 })}
                    className="mixer-fader h-full"
                    title={`${tr.name} Fader: ${gainToDb(tr.volume)} dB (double-click to reset)`}
                  />
                </div>
              </div>

              {/* dB readout & FX indicator */}
              <div className="mt-2 pt-2 border-t border-[#262b35] text-center space-y-1">
                <div className="font-mono tabular-nums text-[11px] font-medium text-[#d5dce6]">
                  {gainToDb(tr.volume)} <span className="text-[9px] text-[#6d7789]">dB</span>
                </div>
                <div className="flex items-center justify-center gap-0.5">
                  {Array.from({ length: Math.min(6, Math.max(0, activeFxCount)) }, (_, i) => (
                    <span key={i} className="w-1.5 h-1.5 rounded-full bg-[#f07b2f]" />
                  ))}
                  {activeFxCount === 0 && (
                    <span className="text-[9px] text-[#555f70]">No FX</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Right-side Insert Effects Rack */}
      <aside className="w-[330px] shrink-0 bg-[#171a20] border-l border-[#262b35] flex flex-col overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-[#262b35] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2 h-4 rounded-sm shrink-0"
              style={{ backgroundColor: selectedTrack.color }}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#f1f5f9] truncate">
                {selectedTrack.name} FX Rack
              </div>
              <div className="text-[10px] text-[#707b8f]">
                {selectedTrack.effects.length} insert plugin{selectedTrack.effects.length === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          <div className="relative">
            <button
              onClick={() => setAddMenuOpen((o) => !o)}
              className="h-7 px-2.5 rounded bg-[#f07b2f] hover:bg-[#ff8d40] text-[#111316] text-[11px] font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add FX
            </button>
            {addMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setAddMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-1 w-52 bg-[#1f242d] border border-[#353d4b] rounded-md shadow-xl py-1 z-50">
                  {(Object.keys(EFFECT_CATALOG) as EffectType[]).map((type) => (
                    <button
                      key={type}
                      onClick={() => {
                        onAddEffect(selectedTrack.id, type);
                        setAddMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#2b323f] flex flex-col"
                    >
                      <span className="text-xs font-medium text-[#e6ebf2]">
                        {EFFECT_CATALOG[type].name}
                      </span>
                      <span className="text-[10px] text-[#7e899b]">
                        {EFFECT_CATALOG[type].description}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* FX Slots List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {selectedTrack.effects.length === 0 ? (
            <div className="h-44 rounded-md border border-dashed border-[#2d3340] flex flex-col items-center justify-center text-center px-6 gap-2">
              <span className="text-xs text-[#98a2b3]">No effects on this insert</span>
              <span className="text-[11px] text-[#647082]">
                Add EQ, Delay, Reverb, Overdrive, Chorus, Compressor, or Filter to shape this bus.
              </span>
            </div>
          ) : (
            selectedTrack.effects.map((fx, idx) => (
              <div
                key={fx.id}
                className={`rounded-md border p-2.5 transition-colors ${
                  fx.enabled
                    ? 'bg-[#1f242c] border-[#313947]'
                    : 'bg-[#16191f] border-[#252a33] opacity-65'
                }`}
              >
                {/* Slot Header */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() => onUpdateEffect(selectedTrack.id, fx.id, { enabled: !fx.enabled })}
                      title={fx.enabled ? 'Bypass effect' : 'Enable effect'}
                      className={`w-5 h-5 rounded-sm border flex items-center justify-center transition-colors ${
                        fx.enabled
                          ? 'bg-[#f07b2f]/20 border-[#f07b2f] text-[#f07b2f]'
                          : 'bg-[#13161b] border-[#313845] text-[#5e6879]'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-semibold text-[#e6ebf2] truncate">
                      {idx + 1}. {EFFECT_CATALOG[fx.type].shortName}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() => onMoveEffect(selectedTrack.id, fx.id, -1)}
                      disabled={idx === 0}
                      className="p-0.5 text-[#707b8f] hover:text-white disabled:opacity-30"
                      title="Move earlier in chain"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onMoveEffect(selectedTrack.id, fx.id, 1)}
                      disabled={idx === selectedTrack.effects.length - 1}
                      className="p-0.5 text-[#707b8f] hover:text-white disabled:opacity-30"
                      title="Move later in chain"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onRemoveEffect(selectedTrack.id, fx.id)}
                      className="p-0.5 ml-1 text-[#707b8f] hover:text-[#f43f5e]"
                      title="Remove effect"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Plugin-specific Controls */}
                {fx.type === 'eq3' && (
                  <div>
                    <EqCurve
                      low={Number(fx.params.lowGain ?? 0)}
                      mid={Number(fx.params.midGain ?? 0)}
                      midFreq={Number(fx.params.midFreq ?? 1100)}
                      high={Number(fx.params.highGain ?? 0)}
                    />
                    <div className="grid grid-cols-4 gap-2 place-items-center">
                      <Knob
                        value={Number(fx.params.lowGain ?? 0)}
                        min={-12}
                        max={12}
                        defaultValue={0}
                        size={32}
                        bipolar
                        label="Low"
                        color="#f07b2f"
                        formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
                        onChange={(v) => updateParam(fx, 'lowGain', v)}
                      />
                      <Knob
                        value={Number(fx.params.midGain ?? 0)}
                        min={-12}
                        max={12}
                        defaultValue={0}
                        size={32}
                        bipolar
                        label="Mid"
                        color="#38bdf8"
                        formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
                        onChange={(v) => updateParam(fx, 'midGain', v)}
                      />
                      <Knob
                        value={Number(fx.params.midFreq ?? 1100)}
                        min={180}
                        max={6000}
                        defaultValue={1100}
                        size={32}
                        label="Freq"
                        color="#38bdf8"
                        formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
                        onChange={(v) => updateParam(fx, 'midFreq', v)}
                      />
                      <Knob
                        value={Number(fx.params.highGain ?? 0)}
                        min={-12}
                        max={12}
                        defaultValue={0}
                        size={32}
                        bipolar
                        label="High"
                        color="#22c55e"
                        formatValue={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}dB`}
                        onChange={(v) => updateParam(fx, 'highGain', v)}
                      />
                    </div>
                  </div>
                )}

                {fx.type === 'delay' && (
                  <div className="grid grid-cols-4 gap-2 place-items-center">
                    <Knob
                      value={Number(fx.params.time ?? 0.36)}
                      min={0.05}
                      max={1.0}
                      defaultValue={0.36}
                      size={32}
                      label="Time"
                      color="#38bdf8"
                      formatValue={(v) => `${Math.round(v * 1000)}ms`}
                      onChange={(v) => updateParam(fx, 'time', v)}
                    />
                    <Knob
                      value={Number(fx.params.feedback ?? 0.38)}
                      min={0}
                      max={0.85}
                      defaultValue={0.38}
                      size={32}
                      label="Fdbk"
                      color="#38bdf8"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'feedback', v)}
                    />
                    <Knob
                      value={Number(fx.params.tone ?? 3200)}
                      min={500}
                      max={10000}
                      defaultValue={3200}
                      size={32}
                      label="Tone"
                      color="#98a2b3"
                      formatValue={(v) => `${(v / 1000).toFixed(1)}k`}
                      onChange={(v) => updateParam(fx, 'tone', v)}
                    />
                    <Knob
                      value={Number(fx.params.mix ?? 0.28)}
                      min={0}
                      max={1}
                      defaultValue={0.28}
                      size={32}
                      label="Mix"
                      color="#f07b2f"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'mix', v)}
                    />
                  </div>
                )}

                {fx.type === 'reverb' && (
                  <div className="grid grid-cols-4 gap-2 place-items-center">
                    <Knob
                      value={Number(fx.params.decay ?? 2.2)}
                      min={0.3}
                      max={5.0}
                      defaultValue={2.2}
                      size={32}
                      label="Decay"
                      color="#818cf8"
                      formatValue={(v) => `${v.toFixed(1)}s`}
                      onChange={(v) => updateParam(fx, 'decay', v)}
                    />
                    <Knob
                      value={Number(fx.params.preDelay ?? 0.02)}
                      min={0}
                      max={0.09}
                      defaultValue={0.02}
                      size={32}
                      label="Pre"
                      color="#818cf8"
                      formatValue={(v) => `${Math.round(v * 1000)}ms`}
                      onChange={(v) => updateParam(fx, 'preDelay', v)}
                    />
                    <Knob
                      value={Number(fx.params.damping ?? 4200)}
                      min={800}
                      max={10000}
                      defaultValue={4200}
                      size={32}
                      label="Damp"
                      color="#98a2b3"
                      formatValue={(v) => `${(v / 1000).toFixed(1)}k`}
                      onChange={(v) => updateParam(fx, 'damping', v)}
                    />
                    <Knob
                      value={Number(fx.params.mix ?? 0.26)}
                      min={0}
                      max={1}
                      defaultValue={0.26}
                      size={32}
                      label="Mix"
                      color="#f07b2f"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'mix', v)}
                    />
                  </div>
                )}

                {fx.type === 'distortion' && (
                  <div className="grid grid-cols-3 gap-2 place-items-center">
                    <Knob
                      value={Number(fx.params.drive ?? 0.35)}
                      min={0}
                      max={1}
                      defaultValue={0.35}
                      size={34}
                      label="Drive"
                      color="#f43f5e"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'drive', v)}
                    />
                    <Knob
                      value={Number(fx.params.tone ?? 3600)}
                      min={600}
                      max={12000}
                      defaultValue={3600}
                      size={34}
                      label="Tone"
                      color="#eab308"
                      formatValue={(v) => `${(v / 1000).toFixed(1)}k`}
                      onChange={(v) => updateParam(fx, 'tone', v)}
                    />
                    <Knob
                      value={Number(fx.params.mix ?? 0.45)}
                      min={0}
                      max={1}
                      defaultValue={0.45}
                      size={34}
                      label="Mix"
                      color="#f07b2f"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'mix', v)}
                    />
                  </div>
                )}

                {fx.type === 'chorus' && (
                  <div className="grid grid-cols-3 gap-2 place-items-center">
                    <Knob
                      value={Number(fx.params.rate ?? 1.4)}
                      min={0.2}
                      max={6}
                      defaultValue={1.4}
                      size={34}
                      label="Rate"
                      color="#14b8a6"
                      formatValue={(v) => `${v.toFixed(1)}Hz`}
                      onChange={(v) => updateParam(fx, 'rate', v)}
                    />
                    <Knob
                      value={Number(fx.params.depth ?? 0.45)}
                      min={0.05}
                      max={1}
                      defaultValue={0.45}
                      size={34}
                      label="Depth"
                      color="#14b8a6"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'depth', v)}
                    />
                    <Knob
                      value={Number(fx.params.mix ?? 0.38)}
                      min={0}
                      max={1}
                      defaultValue={0.38}
                      size={34}
                      label="Mix"
                      color="#f07b2f"
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => updateParam(fx, 'mix', v)}
                    />
                  </div>
                )}

                {fx.type === 'compressor' && (
                  <div className="grid grid-cols-4 gap-2 place-items-center">
                    <Knob
                      value={Number(fx.params.threshold ?? -18)}
                      min={-48}
                      max={0}
                      defaultValue={-18}
                      size={32}
                      label="Thresh"
                      color="#eab308"
                      formatValue={(v) => `${v.toFixed(0)}dB`}
                      onChange={(v) => updateParam(fx, 'threshold', v)}
                    />
                    <Knob
                      value={Number(fx.params.ratio ?? 4)}
                      min={1}
                      max={16}
                      defaultValue={4}
                      size={32}
                      label="Ratio"
                      color="#eab308"
                      formatValue={(v) => `${v.toFixed(1)}:1`}
                      onChange={(v) => updateParam(fx, 'ratio', v)}
                    />
                    <Knob
                      value={Number(fx.params.attack ?? 0.01)}
                      min={0.001}
                      max={0.2}
                      defaultValue={0.01}
                      size={32}
                      label="Atk"
                      color="#98a2b3"
                      formatValue={(v) => `${Math.round(v * 1000)}ms`}
                      onChange={(v) => updateParam(fx, 'attack', v)}
                    />
                    <Knob
                      value={Number(fx.params.release ?? 0.18)}
                      min={0.02}
                      max={0.8}
                      defaultValue={0.18}
                      size={32}
                      label="Rel"
                      color="#98a2b3"
                      formatValue={(v) => `${Math.round(v * 1000)}ms`}
                      onChange={(v) => updateParam(fx, 'release', v)}
                    />
                  </div>
                )}

                {fx.type === 'filter' && (
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={String(fx.params.mode ?? 'lowpass')}
                      onChange={(e) => updateParam(fx, 'mode', e.target.value)}
                      className="h-7 bg-[#121418] border border-[#2d3340] rounded px-2 text-[11px] text-[#e2e8f0]"
                    >
                      <option value="lowpass" className="bg-[#1a1d23]">Lowpass</option>
                      <option value="highpass" className="bg-[#1a1d23]">Highpass</option>
                      <option value="bandpass" className="bg-[#1a1d23]">Bandpass</option>
                    </select>
                    <Knob
                      value={Number(fx.params.cutoff ?? 1800)}
                      min={80}
                      max={14000}
                      defaultValue={1800}
                      size={34}
                      label="Cutoff"
                      color="#f07b2f"
                      formatValue={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)}
                      onChange={(v) => updateParam(fx, 'cutoff', v)}
                    />
                    <Knob
                      value={Number(fx.params.resonance ?? 2.5)}
                      min={0.5}
                      max={14}
                      defaultValue={2.5}
                      size={34}
                      label="Reso"
                      color="#38bdf8"
                      formatValue={(v) => `${v.toFixed(1)}`}
                      onChange={(v) => updateParam(fx, 'resonance', v)}
                    />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
