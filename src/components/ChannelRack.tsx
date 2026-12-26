import React, { useRef, useState } from 'react';
import { Plus, Copy, Trash2, Piano, Sliders, BarChart2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Channel, MixerTrack, Pattern, StepCell } from '../types/daw';
import { Knob } from './Knob';

interface ChannelRackProps {
  channels: Channel[];
  patterns: Pattern[];
  activePattern: Pattern;
  mixerTracks: MixerTrack[];
  selectedChannelId: string;
  currentStep: number;
  isPlaying: boolean;
  onSelectPattern: (id: string) => void;
  onNewPattern: () => void;
  onClonePattern: () => void;
  onRenamePattern: (id: string, name: string) => void;
  onClearPattern: () => void;
  onSetPatternLength: (len: number) => void;
  onSelectChannel: (id: string) => void;
  onUpdateChannel: (id: string, patch: Partial<Channel>) => void;
  onDeleteChannel: (id: string) => void;
  onOpenSynth: (id: string) => void;
  onOpenPianoRoll: (channelId: string) => void;
  onToggleStep: (channelId: string, stepIndex: number, forceValue?: boolean) => void;
  onSetStepVelocity: (channelId: string, stepIndex: number, velocity: number) => void;
  onFillEvery: (channelId: string, interval: number) => void;
  onAddChannelPrompt: () => void;
  onAuditionChannel: (channelId: string) => void;
}

export const ChannelRack: React.FC<ChannelRackProps> = ({
  channels,
  patterns,
  activePattern,
  mixerTracks,
  selectedChannelId,
  currentStep,
  isPlaying,
  onSelectPattern,
  onNewPattern,
  onClonePattern,
  onRenamePattern,
  onClearPattern,
  onSetPatternLength,
  onSelectChannel,
  onUpdateChannel,
  onDeleteChannel,
  onOpenSynth,
  onOpenPianoRoll,
  onToggleStep,
  onSetStepVelocity,
  onFillEvery,
  onAddChannelPrompt,
  onAuditionChannel,
}) => {
  const [showVelocityLane, setShowVelocityLane] = useState(false);
  const [editingPatName, setEditingPatName] = useState(false);
  const [draftPatName, setDraftPatName] = useState(activePattern.name);
  const paintStateRef = useRef<{ active: boolean; value: boolean; channelId: string }>({
    active: false,
    value: true,
    channelId: '',
  });

  const patIndex = patterns.findIndex((p) => p.id === activePattern.id);
  const stepCount = activePattern.lengthSteps;
  const activeStep = isPlaying ? Math.floor(currentStep) % stepCount : -1;
  const hasSolo = channels.some((c) => c.solo);

  const selectedChannel = channels.find((c) => c.id === selectedChannelId) ?? channels[0];
  const selectedSteps: StepCell[] = selectedChannel
    ? activePattern.steps[selectedChannel.id] ?? []
    : [];

  const cycleMixerTrack = (ch: Channel) => {
    const idx = mixerTracks.findIndex((m) => m.id === ch.mixerTrackId);
    const nextIdx = (idx + 1) % mixerTracks.length;
    onUpdateChannel(ch.id, { mixerTrackId: mixerTracks[nextIdx].id });
  };

  return (
    <div
      className="flex-1 flex flex-col bg-[#14171b] overflow-hidden"
      onPointerUp={() => {
        paintStateRef.current.active = false;
      }}
    >
      {/* Pattern Toolbar */}
      <div className="h-11 shrink-0 px-4 bg-[#1a1d23] border-b border-[#262b35] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#8e98a8] uppercase tracking-wider shrink-0">Pattern</span>

          <div className="flex items-center bg-[#121418] border border-[#2a303c] rounded">
            <button
              onClick={() => {
                const prev = (patIndex - 1 + patterns.length) % patterns.length;
                onSelectPattern(patterns[prev].id);
              }}
              className="px-1.5 h-7 text-[#8e98a8] hover:text-white"
              title="Previous Pattern"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={activePattern.id}
              onChange={(e) => onSelectPattern(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#e6ebf2] px-1 h-7 focus:outline-none cursor-pointer"
            >
              {patterns.map((p, i) => (
                <option key={p.id} value={p.id} className="bg-[#1a1d23] text-[#e6ebf2]">
                  {i + 1}. {p.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const next = (patIndex + 1) % patterns.length;
                onSelectPattern(patterns[next].id);
              }}
              className="px-1.5 h-7 text-[#8e98a8] hover:text-white"
              title="Next Pattern"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {editingPatName ? (
            <input
              autoFocus
              value={draftPatName}
              onChange={(e) => setDraftPatName(e.target.value)}
              onBlur={() => {
                setEditingPatName(false);
                if (draftPatName.trim()) onRenamePattern(activePattern.id, draftPatName.trim());
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setEditingPatName(false);
                  if (draftPatName.trim()) onRenamePattern(activePattern.id, draftPatName.trim());
                }
              }}
              className="bg-[#0f1115] border border-[#f07b2f] rounded px-2 py-1 text-xs text-white w-32 focus:outline-none"
            />
          ) : (
            <button
              onClick={() => {
                setDraftPatName(activePattern.name);
                setEditingPatName(true);
              }}
              className="px-2 py-1 rounded text-[11px] text-[#98a2b3] hover:text-white hover:bg-[#252a34] whitespace-nowrap"
              title="Rename current pattern"
            >
              Rename
            </button>
          )}

          <button
            onClick={onNewPattern}
            className="h-7 px-2.5 rounded bg-[#232832] hover:bg-[#2d3442] text-[#dde3ec] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
            title="Create New Pattern"
          >
            <Plus className="w-3 h-3 text-[#f07b2f]" /> New
          </button>
          <button
            onClick={onClonePattern}
            className="h-7 px-2 rounded bg-[#232832] hover:bg-[#2d3442] text-[#cbd3df] text-[11px] flex items-center gap-1 whitespace-nowrap"
            title="Clone Pattern"
          >
            <Copy className="w-3 h-3" /> Clone
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Step length */}
          <div className="flex items-center bg-[#121418] border border-[#2a303c] rounded p-0.5">
            {[16, 32].map((len) => (
              <button
                key={len}
                onClick={() => onSetPatternLength(len)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                  stepCount === len ? 'bg-[#2e3542] text-[#f07b2f]' : 'text-[#7b8597] hover:text-[#cbd3df]'
                }`}
              >
                {len}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowVelocityLane((v) => !v)}
            className={`h-7 px-2.5 rounded border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
              showVelocityLane
                ? 'bg-[#f07b2f]/15 border-[#f07b2f]/50 text-[#f07b2f]'
                : 'bg-[#20242c] border-[#2d333f] text-[#98a2b3] hover:text-white'
            }`}
            title="Toggle Step Velocity Editor"
          >
            <BarChart2 className="w-3.5 h-3.5" /> Velocity
          </button>

          <button
            onClick={onClearPattern}
            className="h-7 px-2 rounded text-[11px] text-[#98a2b3] hover:text-[#f87171] hover:bg-[#262a34] whitespace-nowrap"
            title="Clear all steps and notes in this pattern"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Main Step Sequencer Grid */}
      <div className="flex-1 overflow-auto p-4">
        <div className="inline-block min-w-full">
          {/* Beat ruler */}
          <div className="flex items-center mb-1.5 pl-[318px] pr-2">
            {Array.from({ length: stepCount }, (_, i) => {
              const isBeat = i % 4 === 0;
              const isBar = i % 16 === 0;
              const isNow = activeStep === i;
              return (
                <div
                  key={i}
                  className={`w-[28px] shrink-0 text-center font-mono tabular-nums text-[10px] mr-[3px] ${
                    i % 4 === 3 ? 'mr-[8px]' : ''
                  } ${
                    isNow
                      ? 'text-[#f07b2f] font-semibold'
                      : isBar
                        ? 'text-[#cbd3df]'
                        : isBeat
                          ? 'text-[#8490a2]'
                          : 'text-[#495262]'
                  }`}
                >
                  {isBeat ? Math.floor(i / 4) + 1 : '·'}
                </div>
              );
            })}
          </div>

          {/* Channel Rows */}
          <div className="space-y-1.5">
            {channels.map((ch) => {
              const isSelected = ch.id === selectedChannelId;
              const chNotes = activePattern.notes.filter((n) => n.channelId === ch.id);
              const hasPianoNotes = chNotes.length > 0;
              const cells = activePattern.steps[ch.id] ?? [];
              const mixerTrack = mixerTracks.find((m) => m.id === ch.mixerTrackId);
              const isAudible = hasSolo ? ch.solo && !ch.muted : !ch.muted;

              // Calculate pitch bounds for mini piano preview
              const minPitch = hasPianoNotes ? Math.min(...chNotes.map((n) => n.pitch)) - 2 : 48;
              const maxPitch = hasPianoNotes ? Math.max(...chNotes.map((n) => n.pitch)) + 2 : 72;
              const pitchSpan = Math.max(12, maxPitch - minPitch);

              return (
                <div
                  key={ch.id}
                  onClick={() => onSelectChannel(ch.id)}
                  className={`group flex items-center rounded-md border px-2 py-1.5 transition-colors ${
                    isSelected
                      ? 'bg-[#1f242c] border-[#3d4656]'
                      : 'bg-[#191c22] border-[#252a33] hover:border-[#323947]'
                  } ${!isAudible ? 'opacity-55' : ''}`}
                >
                  {/* Controls cluster (fixed width 310px) */}
                  <div className="w-[310px] shrink-0 flex items-center gap-2 pr-2">
                    {/* Mute / Solo LEDs */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateChannel(ch.id, { muted: !ch.muted });
                        }}
                        title={ch.muted ? 'Unmute channel' : 'Mute channel'}
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center text-[8px] font-bold transition-colors ${
                          ch.muted
                            ? 'bg-[#181b20] border-[#363d4a] text-[#555f70]'
                            : 'bg-[#22c55e]/20 border-[#22c55e]/70 text-[#22c55e]'
                        }`}
                      >
                        M
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateChannel(ch.id, { solo: !ch.solo });
                        }}
                        title={ch.solo ? 'Unsolo channel' : 'Solo channel'}
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center text-[8px] font-bold transition-colors ${
                          ch.solo
                            ? 'bg-[#eab308]/25 border-[#eab308] text-[#eab308]'
                            : 'bg-[#181b20] border-[#2f3542] text-[#647082] hover:text-[#cbd3df]'
                        }`}
                      >
                        S
                      </button>
                    </div>

                    {/* Pan & Volume Knobs */}
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Knob
                        value={ch.pan}
                        min={-1}
                        max={1}
                        defaultValue={0}
                        size={24}
                        bipolar
                        color="#38bdf8"
                        formatValue={(v) => (Math.abs(v) < 0.04 ? 'C' : v < 0 ? `${Math.round(-v * 100)}L` : `${Math.round(v * 100)}R`)}
                        onChange={(pan) => onUpdateChannel(ch.id, { pan })}
                      />
                      <Knob
                        value={ch.volume}
                        min={0}
                        max={1.25}
                        defaultValue={0.85}
                        size={24}
                        color={ch.color}
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                        onChange={(volume) => onUpdateChannel(ch.id, { volume })}
                      />
                    </div>

                    {/* Mixer Track Routing Badge */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleMixerTrack(ch);
                      }}
                      title={`Routed to ${mixerTrack?.name ?? 'Master'} — click to change mixer insert`}
                      className="w-7 h-6 rounded bg-[#101216] border border-[#2b313e] font-mono tabular-nums text-[10px] font-medium text-[#cbd3df] hover:border-[#f07b2f] hover:text-[#f07b2f] shrink-0"
                    >
                      {mixerTrack ? (mixerTrack.index === 0 ? 'M' : mixerTrack.index.toString().padStart(2, '0')) : 'M'}
                    </button>

                    {/* Channel Name Button -> Opens Synth */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectChannel(ch.id);
                        onAuditionChannel(ch.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        onOpenSynth(ch.id);
                      }}
                      title="Click to audition, double-click to open synth"
                      className={`flex-1 h-7 rounded px-2.5 flex items-center gap-2 text-left border transition-colors min-w-0 ${
                        isSelected
                          ? 'bg-[#2a313d] border-[#4b566a] text-white'
                          : 'bg-[#222730] border-[#2e3441] text-[#d5dce6] hover:bg-[#2a303b]'
                      }`}
                    >
                      <span className="w-1.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: ch.color }} />
                      <span className="text-xs font-medium truncate">{ch.name}</span>
                    </button>

                    {/* Quick Synth & Piano Roll Buttons */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSynth(ch.id);
                      }}
                      title="Open Virtual Instrument Controls"
                      className="w-6 h-6 rounded flex items-center justify-center text-[#7c8798] hover:text-[#f07b2f] hover:bg-[#2b313c] shrink-0"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPianoRoll(ch.id);
                      }}
                      title="Open in Piano Roll"
                      className={`w-6 h-6 rounded flex items-center justify-center hover:bg-[#2b313c] shrink-0 ${
                        hasPianoNotes ? 'text-[#38bdf8]' : 'text-[#7c8798] hover:text-white'
                      }`}
                    >
                      <Piano className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteChannel(ch.id);
                      }}
                      title="Remove channel"
                      className="w-5 h-6 rounded flex items-center justify-center text-[#5b6475] hover:text-[#f43f5e] opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Step Grid OR Mini Piano Roll Preview */}
                  {hasPianoNotes ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPianoRoll(ch.id);
                      }}
                      title="Contains Piano Roll notes — click to edit in Piano Roll"
                      className="relative h-8 rounded bg-[#101318] border border-[#2a313e] hover:border-[#f07b2f]/60 overflow-hidden flex items-center cursor-pointer transition-colors"
                      style={{ width: stepCount * 31 + Math.floor(stepCount / 4) * 5 - 5 }}
                    >
                      {/* Beat gridlines */}
                      {Array.from({ length: stepCount / 4 }, (_, bi) => (
                        <div
                          key={bi}
                          className="absolute top-0 bottom-0 border-l border-[#202631]"
                          style={{ left: `${(bi / (stepCount / 4)) * 100}%` }}
                        />
                      ))}
                      {/* Active playhead line */}
                      {activeStep >= 0 && (
                        <div
                          className="absolute top-0 bottom-0 w-[2px] bg-[#f07b2f]/90 pointer-events-none z-10"
                          style={{ left: `${(activeStep / stepCount) * 100}%` }}
                        />
                      )}
                      {/* Mini note bars */}
                      {chNotes.map((note) => {
                        const leftPct = (note.startStep / stepCount) * 100;
                        const widthPct = Math.max(1.2, (note.durationSteps / stepCount) * 100);
                        const topPct = 100 - ((note.pitch - minPitch) / pitchSpan) * 86 - 10;
                        return (
                          <div
                            key={note.id}
                            className="absolute h-[3.5px] rounded-[1px]"
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              top: `${Math.max(6, Math.min(88, topPct))}%`,
                              backgroundColor: ch.color,
                              opacity: 0.45 + note.velocity * 0.55,
                            }}
                          />
                        );
                      })}
                    </button>
                  ) : (
                    <div className="flex items-center">
                      {Array.from({ length: stepCount }, (_, i) => {
                        const cell = cells[i];
                        const isActive = Boolean(cell?.active);
                        const isGroupAlt = Math.floor(i / 4) % 2 === 1;
                        const isNow = activeStep === i;
                        const vel = cell?.velocity ?? 0.8;

                        return (
                          <button
                            key={i}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              if (e.button === 2) {
                                paintStateRef.current = { active: true, value: false, channelId: ch.id };
                                onToggleStep(ch.id, i, false);
                              } else {
                                const nextVal = !isActive;
                                paintStateRef.current = { active: true, value: nextVal, channelId: ch.id };
                                onToggleStep(ch.id, i, nextVal);
                              }
                            }}
                            onPointerEnter={() => {
                              if (paintStateRef.current.active && paintStateRef.current.channelId === ch.id) {
                                onToggleStep(ch.id, i, paintStateRef.current.value);
                              }
                            }}
                            onContextMenu={(e) => e.preventDefault()}
                            className={`relative w-[28px] h-8 shrink-0 rounded-[4px] border mr-[3px] transition-all duration-75 ${
                              i % 4 === 3 ? 'mr-[8px]' : ''
                            } ${
                              isNow ? 'ring-1 ring-[#f07b2f] ring-offset-1 ring-offset-[#14171b]' : ''
                            } ${
                              isActive
                                ? 'border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                                : isGroupAlt
                                  ? 'bg-[#2a303b] border-[#363d4b] hover:bg-[#353d4b]'
                                  : 'bg-[#20242c] border-[#2c323e] hover:bg-[#2b313c]'
                            }`}
                            style={
                              isActive
                                ? {
                                    backgroundColor: ch.color,
                                    opacity: 0.55 + vel * 0.45,
                                  }
                                : undefined
                            }
                            title={`Step ${i + 1}${isActive ? ` (Vel ${Math.round(vel * 100)}%)` : ''}`}
                          >
                            {/* Hardware LED indicator bar at top of step */}
                            <span
                              className={`block mx-auto w-3 h-[3px] rounded-full transition-colors ${
                                isActive ? 'bg-white/85' : isNow ? 'bg-[#f07b2f]' : 'bg-[#13161b]'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add channel & quick fill row */}
          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <button
              onClick={onAddChannelPrompt}
              className="h-8 px-3 rounded border border-dashed border-[#363e4d] hover:border-[#f07b2f] text-xs font-medium text-[#b8c2d1] hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#f07b2f]" /> Add Channel
            </button>

            {selectedChannel && (
              <div className="flex items-center gap-1.5 text-[11px] text-[#7e899b]">
                <span>Quick fill {selectedChannel.name}:</span>
                {[2, 4, 8].map((interval) => (
                  <button
                    key={interval}
                    onClick={() => onFillEvery(selectedChannel.id, interval)}
                    className="px-2 py-1 rounded bg-[#1f242c] hover:bg-[#2b323e] text-[#cbd3df] transition-colors"
                  >
                    Every {interval}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Step Velocity Editor Lane */}
      {showVelocityLane && selectedChannel && (
        <div className="h-[132px] shrink-0 bg-[#12151a] border-t border-[#262b35] px-4 py-2.5 flex flex-col">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selectedChannel.color }} />
              <span className="font-medium text-[#e2e8f0]">{selectedChannel.name}</span>
              <span className="text-[#6f7989]">· Step Velocity</span>
            </div>
            <span className="text-[10px] text-[#6f7989]">Click or drag bars to sculpt groove</span>
          </div>
          <div className="flex-1 flex items-end pl-[318px] gap-[3px]">
            {Array.from({ length: stepCount }, (_, i) => {
              const cell = selectedSteps[i];
              const active = Boolean(cell?.active);
              const vel = cell?.velocity ?? 0;
              return (
                <div
                  key={i}
                  className={`relative w-[28px] h-full bg-[#1a1e25] rounded-sm cursor-ns-resize flex items-end overflow-hidden ${
                    i % 4 === 3 ? 'mr-[5px]' : ''
                  }`}
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const v = Math.max(0.08, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
                    if (!active) onToggleStep(selectedChannel.id, i, true);
                    onSetStepVelocity(selectedChannel.id, i, v);
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 1) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const v = Math.max(0.08, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
                    onSetStepVelocity(selectedChannel.id, i, v);
                  }}
                >
                  <div
                    className="w-full rounded-t-[2px] transition-all duration-75"
                    style={{
                      height: active ? `${Math.round(vel * 100)}%` : '0%',
                      backgroundColor: selectedChannel.color,
                      opacity: 0.85,
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
