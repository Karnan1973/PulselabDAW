import React, { useRef, useState } from 'react';
import {
  Plus,
  Mic,
  Upload,
  ZoomIn,
  ZoomOut,
  Trash2,
  AudioLines,
} from 'lucide-react';
import type {
  AudioClipAsset,
  MixerTrack,
  Pattern,
  PlaylistClip,
  PlaylistTrack,
} from '../types/daw';

interface PlaylistProps {
  tracks: PlaylistTrack[];
  clips: PlaylistClip[];
  patterns: Pattern[];
  audioClips: AudioClipAsset[];
  mixerTracks: MixerTrack[];
  activePatternId: string;
  totalBars: number;
  loopRangeBars: [number, number];
  currentBar: number;
  isPlaying: boolean;
  isRecording: boolean;
  recordingTrackId: string | null;
  recordingStartBar: number;
  micLevel: number;
  onSelectPattern: (id: string) => void;
  onOpenPatternEditor: (id: string) => void;
  onAddTrack: () => void;
  onUpdateTrack: (id: string, patch: Partial<PlaylistTrack>) => void;
  onDeleteTrack: (id: string) => void;
  onAddClip: (clip: PlaylistClip) => void;
  onUpdateClip: (id: string, patch: Partial<PlaylistClip>) => void;
  onDeleteClip: (id: string) => void;
  onSeekBar: (bar: number) => void;
  onImportAudio: () => void;
  onSetLoopEnd: (bars: number) => void;
}

const TRACK_HEADER_W = 220;
const ROW_H = 62;

export const Playlist: React.FC<PlaylistProps> = ({
  tracks,
  clips,
  patterns,
  audioClips,
  mixerTracks,
  activePatternId,
  totalBars,
  loopRangeBars,
  currentBar,
  isPlaying,
  isRecording,
  recordingTrackId,
  recordingStartBar,
  micLevel,
  onSelectPattern,
  onOpenPatternEditor,
  onAddTrack,
  onUpdateTrack,
  onDeleteTrack,
  onAddClip,
  onUpdateClip,
  onDeleteClip,
  onSeekBar,
  onImportAudio,
  onSetLoopEnd,
}) => {
  const [barWidth, setBarWidth] = useState(84);
  const [draggingClip, setDraggingClip] = useState<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origStartBar: number;
    origLengthBars: number;
    origTrackIdx: number;
  } | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const gridWidth = totalBars * barWidth;
  const hasSolo = tracks.some((t) => t.solo);

  const selectedPattern = patterns.find((p) => p.id === activePatternId) ?? patterns[0];

  const snapBar = (bar: number) => Math.max(0, Math.round(bar * 2) / 2);

  const handleTrackGridClick = (e: React.MouseEvent<HTMLDivElement>, track: PlaylistTrack) => {
    if (draggingClip || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-clip="true"]')) return;
    if (!selectedPattern) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickBar = Math.floor((e.clientX - rect.left) / barWidth);
    const lenBars = Math.max(1, selectedPattern.lengthSteps / 16);
    onAddClip({
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trackId: track.id,
      kind: 'pattern',
      patternId: selectedPattern.id,
      name: selectedPattern.name,
      color: selectedPattern.color,
      startBar: Math.max(0, Math.min(totalBars - 1, clickBar)),
      lengthBars: lenBars,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingClip) return;
    const dx = e.clientX - draggingClip.startX;
    const dy = e.clientY - draggingClip.startY;
    const dBars = dx / barWidth;

    if (draggingClip.mode === 'resize') {
      const nextLen = Math.max(0.5, snapBar(draggingClip.origLengthBars + dBars));
      onUpdateClip(draggingClip.id, { lengthBars: nextLen });
    } else {
      const nextStart = Math.max(0, Math.min(totalBars - 0.5, snapBar(draggingClip.origStartBar + dBars)));
      const dRows = Math.round(dy / ROW_H);
      const nextTrackIdx = Math.max(0, Math.min(tracks.length - 1, draggingClip.origTrackIdx + dRows));
      onUpdateClip(draggingClip.id, {
        startBar: nextStart,
        trackId: tracks[nextTrackIdx].id,
      });
    }
  };

  const handlePointerUp = () => {
    if (draggingClip) setDraggingClip(null);
  };

  const cycleMixerTrack = (tr: PlaylistTrack) => {
    const idx = mixerTracks.findIndex((m) => m.id === tr.mixerTrackId);
    const nextIdx = (idx + 1) % mixerTracks.length;
    onUpdateTrack(tr.id, { mixerTrackId: mixerTracks[nextIdx].id });
  };

  return (
    <div
      className="flex-1 flex flex-col bg-[#14171b] overflow-hidden"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* Playlist Toolbar */}
      <div className="h-11 shrink-0 px-4 bg-[#1a1d23] border-b border-[#262b35] flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-[#8e98a8] uppercase tracking-wider">Stamp Pattern</span>
          <div className="flex items-center gap-1">
            {patterns.map((p) => (
              <button
                key={p.id}
                onClick={() => onSelectPattern(p.id)}
                className={`h-7 px-2.5 rounded border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  p.id === activePatternId
                    ? 'bg-[#2a313e] border-[#4b566b] text-white'
                    : 'bg-[#13161b] border-[#262b34] text-[#8e98a8] hover:text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: p.color }} />
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#8e98a8]">
            <span>Loop bars</span>
            <select
              value={loopRangeBars[1]}
              onChange={(e) => onSetLoopEnd(Number(e.target.value))}
              className="h-7 bg-[#121418] border border-[#2a303c] rounded px-1.5 font-mono text-[11px] text-[#e6ebf2] focus:outline-none"
            >
              {[4, 8, 12, 16].map((b) => (
                <option key={b} value={b} className="bg-[#1a1d23]">
                  {b}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={onImportAudio}
            className="h-7 px-2.5 rounded bg-[#232832] hover:bg-[#2d3442] text-[#e2e8f0] text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap"
            title="Import WAV, MP3, or OGG audio file onto timeline"
          >
            <Upload className="w-3.5 h-3.5 text-[#22c55e]" /> Import Audio
          </button>

          <button
            onClick={onAddTrack}
            className="h-7 px-2.5 rounded bg-[#232832] hover:bg-[#2d3442] text-[#e2e8f0] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#f07b2f]" /> Add Track
          </button>

          <div className="flex items-center bg-[#121418] border border-[#2a303c] rounded">
            <button
              onClick={() => setBarWidth((w) => Math.max(44, w - 14))}
              className="w-6 h-7 flex items-center justify-center text-[#8490a2] hover:text-white"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setBarWidth((w) => Math.min(180, w + 14))}
              className="w-6 h-7 flex items-center justify-center text-[#8490a2] hover:text-white"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Timeline Scroll Area */}
      <div className="flex-1 overflow-auto relative">
        <div className="inline-flex flex-col min-w-full" style={{ width: Math.max(TRACK_HEADER_W + gridWidth, 960) }}>
          {/* Ruler Row */}
          <div className="flex sticky top-0 z-20 h-7 bg-[#181b21] border-b border-[#272c36]">
            <div
              className="sticky left-0 z-30 shrink-0 bg-[#181b21] border-r border-[#272c36] px-3 flex items-center justify-between text-[10px] font-mono text-[#7c8798]"
              style={{ width: TRACK_HEADER_W }}
            >
              <span>TRACKS</span>
              <span>ARM / FX</span>
            </div>
            <div
              className="relative cursor-pointer shrink-0"
              style={{ width: gridWidth }}
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const bar = Math.max(0, Math.min(totalBars - 0.1, (e.clientX - rect.left) / barWidth));
                onSeekBar(bar);
              }}
            >
              {/* Loop Region highlight */}
              <div
                className="absolute top-0 bottom-0 bg-[#22c55e]/12 border-b-2 border-[#22c55e]"
                style={{
                  left: loopRangeBars[0] * barWidth,
                  width: Math.max(0, (loopRangeBars[1] - loopRangeBars[0]) * barWidth),
                }}
              />
              {Array.from({ length: totalBars }, (_, b) => (
                <div
                  key={b}
                  className="absolute top-0 bottom-0 border-l border-[#343c4c] pl-1.5 flex items-center text-[11px] font-mono tabular-nums text-[#b5bfd0]"
                  style={{ left: b * barWidth, width: barWidth }}
                >
                  {b + 1}
                </div>
              ))}
              {/* Playhead indicator */}
              <div
                className="absolute top-0 bottom-0 w-2 -ml-1 flex justify-center pointer-events-none"
                style={{ left: currentBar * barWidth }}
              >
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[7px] border-l-transparent border-r-transparent border-t-[#f07b2f]" />
              </div>
            </div>
          </div>

          {/* Track Rows */}
          <div ref={gridRef} className="relative flex flex-col">
            {tracks.map((tr, trIdx) => {
              const trackClips = clips.filter((c) => c.trackId === tr.id);
              const isAudible = hasSolo ? tr.solo && !tr.muted : !tr.muted;
              const mixer = mixerTracks.find((m) => m.id === tr.mixerTrackId);
              const isThisRecording = isRecording && recordingTrackId === tr.id;

              return (
                <div
                  key={tr.id}
                  className={`flex border-b border-[#222730] group ${!isAudible ? 'opacity-55' : ''}`}
                  style={{ height: ROW_H }}
                >
                  {/* Sticky Track Header */}
                  <div
                    className="sticky left-0 z-10 shrink-0 bg-[#191d23] border-r border-[#272c36] px-2.5 py-1.5 flex flex-col justify-between"
                    style={{ width: TRACK_HEADER_W }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-4 rounded-sm shrink-0" style={{ backgroundColor: tr.color }} />
                        <span className="text-xs font-medium text-[#e2e8f0] truncate">{tr.name}</span>
                      </div>
                      <button
                        onClick={() => onDeleteTrack(tr.id)}
                        title="Delete track"
                        className="p-0.5 text-[#5b6475] hover:text-[#f43f5e] opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onUpdateTrack(tr.id, { muted: !tr.muted })}
                        className={`w-5 h-5 rounded-sm border text-[9px] font-bold transition-colors ${
                          tr.muted
                            ? 'bg-[#13161b] border-[#313845] text-[#5c6577]'
                            : 'bg-[#22c55e]/20 border-[#22c55e]/70 text-[#22c55e]'
                        }`}
                        title={tr.muted ? 'Unmute track' : 'Mute track'}
                      >
                        M
                      </button>
                      <button
                        onClick={() => onUpdateTrack(tr.id, { solo: !tr.solo })}
                        className={`w-5 h-5 rounded-sm border text-[9px] font-bold transition-colors ${
                          tr.solo
                            ? 'bg-[#eab308]/25 border-[#eab308] text-[#eab308]'
                            : 'bg-[#13161b] border-[#2d3340] text-[#6d7789] hover:text-white'
                        }`}
                        title={tr.solo ? 'Unsolo track' : 'Solo track'}
                      >
                        S
                      </button>
                      <button
                        onClick={() => onUpdateTrack(tr.id, { armed: !tr.armed })}
                        className={`w-5 h-5 rounded-sm border flex items-center justify-center transition-colors ${
                          tr.armed
                            ? 'bg-[#f43f5e] border-[#fb7185] text-white'
                            : 'bg-[#13161b] border-[#2d3340] text-[#f43f5e]/70 hover:text-[#f43f5e]'
                        }`}
                        title={tr.armed ? 'Disarm microphone recording' : 'Arm track for audio recording'}
                      >
                        <Mic className="w-3 h-3" />
                      </button>

                      {/* Mini track volume */}
                      <input
                        type="range"
                        min={0}
                        max={1.25}
                        step={0.01}
                        value={tr.volume}
                        onChange={(e) => onUpdateTrack(tr.id, { volume: Number(e.target.value) })}
                        className="studio-slider flex-1 min-w-[40px]"
                        title={`Track Volume: ${Math.round(tr.volume * 100)}%`}
                      />

                      <button
                        onClick={() => cycleMixerTrack(tr)}
                        title={`Routed to ${mixer?.name ?? 'Master'}`}
                        className="w-6 h-5 rounded bg-[#101216] border border-[#2b313d] font-mono text-[9px] text-[#b5bfd0] hover:border-[#f07b2f]"
                      >
                        {mixer ? (mixer.index === 0 ? 'M' : mixer.index.toString().padStart(2, '0')) : 'M'}
                      </button>
                    </div>

                    {/* Live mic input bar when armed */}
                    {tr.armed && (
                      <div className="h-[3px] w-full bg-[#0e1014] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-75 ${
                            isThisRecording ? 'bg-[#f43f5e]' : 'bg-[#22c55e]'
                          }`}
                          style={{ width: `${Math.min(100, Math.round(micLevel * 100))}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Timeline Grid Lane */}
                  <div
                    onClick={(e) => handleTrackGridClick(e, tr)}
                    className={`relative shrink-0 cursor-crosshair ${
                      trIdx % 2 === 0 ? 'bg-[#14171c]' : 'bg-[#161a20]'
                    }`}
                    style={{ width: gridWidth, height: ROW_H }}
                  >
                    {/* Bar & half-bar grid lines */}
                    {Array.from({ length: totalBars }, (_, b) => (
                      <React.Fragment key={b}>
                        <div
                          className="absolute top-0 bottom-0 border-l border-[#252b35] pointer-events-none"
                          style={{ left: b * barWidth }}
                        />
                        <div
                          className="absolute top-0 bottom-0 border-l border-[#1c212a] pointer-events-none"
                          style={{ left: (b + 0.5) * barWidth }}
                        />
                      </React.Fragment>
                    ))}

                    {/* Existing Clips */}
                    {trackClips.map((clip) => {
                      const asset =
                        clip.kind === 'audio' && clip.audioClipId
                          ? audioClips.find((a) => a.id === clip.audioClipId)
                          : undefined;
                      const widthPx = Math.max(20, clip.lengthBars * barWidth - 2);

                      return (
                        <div
                          key={clip.id}
                          data-clip="true"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            if (e.button === 2) {
                              onDeleteClip(clip.id);
                              return;
                            }
                            const isEdge =
                              e.clientX - e.currentTarget.getBoundingClientRect().left > widthPx - 10;
                            setDraggingClip({
                              id: clip.id,
                              mode: isEdge ? 'resize' : 'move',
                              startX: e.clientX,
                              startY: e.clientY,
                              origStartBar: clip.startBar,
                              origLengthBars: clip.lengthBars,
                              origTrackIdx: trIdx,
                            });
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (clip.kind === 'pattern' && clip.patternId) {
                              onOpenPatternEditor(clip.patternId);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            onDeleteClip(clip.id);
                          }}
                          title={`${clip.name} — Drag to move, edge to resize, right-click to remove${clip.kind === 'pattern' ? ', double-click to edit pattern' : ''}`}
                          className="absolute top-1 bottom-1 rounded border overflow-hidden cursor-grab active:cursor-grabbing flex flex-col select-none shadow-sm"
                          style={{
                            left: clip.startBar * barWidth + 1,
                            width: widthPx,
                            backgroundColor: `${clip.color}28`,
                            borderColor: `${clip.color}aa`,
                          }}
                        >
                          {/* Clip Header Bar */}
                          <div
                            className="h-[18px] px-1.5 flex items-center justify-between text-[10px] font-semibold text-[#111316] shrink-0"
                            style={{ backgroundColor: clip.color }}
                          >
                            <span className="truncate flex items-center gap-1">
                              {clip.kind === 'audio' && <AudioLines className="w-2.5 h-2.5 shrink-0" />}
                              {clip.name}
                            </span>
                          </div>

                          {/* Clip Body: Waveform or Mini Pattern Bars */}
                          <div className="flex-1 relative px-1 flex items-center overflow-hidden">
                            {clip.kind === 'audio' && asset && asset.peaks.length > 0 ? (
                              <svg
                                viewBox={`0 0 ${asset.peaks.length} 100`}
                                preserveAspectRatio="none"
                                className="w-full h-full"
                              >
                                {asset.peaks.map((p, i) => {
                                  const bh = Math.max(4, p * 86);
                                  return (
                                    <rect
                                      key={i}
                                      x={i}
                                      y={50 - bh / 2}
                                      width={0.8}
                                      height={bh}
                                      fill={clip.color}
                                      opacity={0.9}
                                    />
                                  );
                                })}
                              </svg>
                            ) : (
                              <div className="w-full h-full flex flex-col justify-center gap-[3px] opacity-65">
                                <div className="flex gap-1">
                                  {Array.from({ length: Math.min(8, Math.max(2, Math.round(clip.lengthBars * 2))) }, (_, i) => (
                                    <div
                                      key={i}
                                      className="h-[3px] rounded-full flex-1"
                                      style={{ backgroundColor: clip.color }}
                                    />
                                  ))}
                                </div>
                                <div className="flex gap-1.5">
                                  {Array.from({ length: Math.min(6, Math.max(2, Math.round(clip.lengthBars * 1.5))) }, (_, i) => (
                                    <div
                                      key={i}
                                      className="h-[3px] rounded-full flex-1"
                                      style={{ backgroundColor: clip.color, opacity: 0.7 }}
                                    />
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Right Resize Handle */}
                          <div className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/25" />
                        </div>
                      );
                    })}

                    {/* Live Recording Clip Placeholder */}
                    {isThisRecording && (
                      <div
                        className="absolute top-1 bottom-1 rounded border border-[#fb7185] bg-[#f43f5e]/25 overflow-hidden flex flex-col pointer-events-none"
                        style={{
                          left: recordingStartBar * barWidth + 1,
                          width: Math.max(12, (currentBar - recordingStartBar) * barWidth),
                        }}
                      >
                        <div className="h-[18px] px-1.5 bg-[#f43f5e] text-[10px] font-semibold text-white flex items-center gap-1">
                          Recording...
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Continuous Playhead Line across all tracks */}
            <div
              className={`absolute top-0 bottom-0 w-[1.5px] pointer-events-none z-10 ${
                isPlaying ? 'bg-[#f07b2f]' : 'bg-[#f07b2f]/50'
              }`}
              style={{ left: TRACK_HEADER_W + currentBar * barWidth }}
            />
          </div>

          {/* Footer quick tip */}
          <div className="px-4 py-2.5 text-[11px] text-[#6d7789] flex items-center justify-between border-t border-[#1e222a]">
            <span>Click any empty grid bar to place the selected pattern. Right-click a clip to remove it.</span>
            <span>To record live audio: arm a track (mic button) and press Record.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
