import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Music, Disc3, AudioLines, FolderKanban, Upload } from 'lucide-react';
import { INSTRUMENT_CATALOG } from '../audio/presets';
import type { AudioClipAsset, InstrumentKind, Pattern } from '../types/daw';

interface BrowserSidebarProps {
  patterns: Pattern[];
  activePatternId: string;
  audioClips: AudioClipAsset[];
  onAddChannel: (kind: InstrumentKind, name: string, color: string) => void;
  onAuditionInstrument: (kind: InstrumentKind) => void;
  onSelectPattern: (id: string) => void;
  onLoadTemplate: (template: 'trap' | 'lofi' | 'blank') => void;
  onImportAudio: () => void;
  onPlaceAudioClip: (assetId: string) => void;
}

export const BrowserSidebar: React.FC<BrowserSidebarProps> = ({
  patterns,
  activePatternId,
  audioClips,
  onAddChannel,
  onAuditionInstrument,
  onSelectPattern,
  onLoadTemplate,
  onImportAudio,
  onPlaceAudioClip,
}) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    synths: true,
    drums: true,
    patterns: true,
    audio: true,
    templates: false,
  });

  const toggle = (key: string) => setOpenSections((s) => ({ ...s, [key]: !s[key] }));

  const drums = INSTRUMENT_CATALOG.filter((i) => i.category === 'Drums');
  const synths = INSTRUMENT_CATALOG.filter((i) => i.category === 'Synths');

  return (
    <aside className="w-[216px] shrink-0 bg-[#15181d] border-r border-[#252a33] flex flex-col overflow-hidden">
      <div className="px-3 py-2.5 border-b border-[#232831] flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wider text-[#98a2b3] uppercase">Browser</span>
        <span className="text-[10px] text-[#647082]">Click to preview</span>
      </div>

      <div className="flex-1 overflow-y-auto py-1 text-xs">
        {/* Virtual Instruments */}
        <div>
          <button
            onClick={() => toggle('synths')}
            className="w-full px-2.5 py-1.5 flex items-center gap-1.5 text-[#cbd3df] hover:bg-[#1e222a] font-medium"
          >
            {openSections.synths ? <ChevronDown className="w-3.5 h-3.5 text-[#6f7989]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#6f7989]" />}
            <Music className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>Virtual Synths</span>
          </button>
          {openSections.synths && (
            <div className="pl-3 pr-1.5 pb-1 space-y-0.5">
              {synths.map((inst) => (
                <div
                  key={inst.kind}
                  className="group flex items-center justify-between px-2 py-1 rounded hover:bg-[#1f242d] cursor-pointer"
                  onClick={() => onAuditionInstrument(inst.kind)}
                  title={`${inst.description} — click to audition`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-1.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: inst.color }} />
                    <span className="truncate text-[#d5dce6]">{inst.name}</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddChannel(inst.kind, inst.name, inst.color);
                    }}
                    title={`Add ${inst.name} to Channel Rack`}
                    className="p-0.5 rounded text-[#7c8798] hover:text-[#f07b2f] hover:bg-[#2a303b] opacity-80 group-hover:opacity-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Drum Synthesizers */}
        <div>
          <button
            onClick={() => toggle('drums')}
            className="w-full px-2.5 py-1.5 flex items-center gap-1.5 text-[#cbd3df] hover:bg-[#1e222a] font-medium"
          >
            {openSections.drums ? <ChevronDown className="w-3.5 h-3.5 text-[#6f7989]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#6f7989]" />}
            <Disc3 className="w-3.5 h-3.5 text-[#f07b2f]" />
            <span>Drum Synthesizers</span>
          </button>
          {openSections.drums && (
            <div className="pl-3 pr-1.5 pb-1 space-y-0.5">
              {drums.map((inst) => (
                <div
                  key={inst.kind}
                  className="group flex items-center justify-between px-2 py-1 rounded hover:bg-[#1f242d] cursor-pointer"
                  onClick={() => onAuditionInstrument(inst.kind)}
                  title={`${inst.description} — click to audition`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-1.5 h-3.5 rounded-sm shrink-0" style={{ backgroundColor: inst.color }} />
                    <span className="truncate text-[#d5dce6]">{inst.name}</span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddChannel(inst.kind, inst.name, inst.color);
                    }}
                    title={`Add ${inst.name} to Channel Rack`}
                    className="p-0.5 rounded text-[#7c8798] hover:text-[#f07b2f] hover:bg-[#2a303b] opacity-80 group-hover:opacity-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Patterns */}
        <div>
          <button
            onClick={() => toggle('patterns')}
            className="w-full px-2.5 py-1.5 flex items-center gap-1.5 text-[#cbd3df] hover:bg-[#1e222a] font-medium"
          >
            {openSections.patterns ? <ChevronDown className="w-3.5 h-3.5 text-[#6f7989]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#6f7989]" />}
            <span className="w-3.5 h-3.5 text-center font-mono text-[10px] text-[#eab308]">P</span>
            <span>Patterns</span>
          </button>
          {openSections.patterns && (
            <div className="pl-3 pr-1.5 pb-1 space-y-0.5">
              {patterns.map((pat, idx) => (
                <button
                  key={pat.id}
                  onClick={() => onSelectPattern(pat.id)}
                  className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left transition-colors ${
                    pat.id === activePatternId
                      ? 'bg-[#262c37] text-white'
                      : 'text-[#b5bfd0] hover:bg-[#1f242d]'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[#7c8798] w-4">{idx + 1}</span>
                  <span className="w-1.5 h-3 rounded-sm shrink-0" style={{ backgroundColor: pat.color }} />
                  <span className="truncate">{pat.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Audio Clips / Takes */}
        <div>
          <button
            onClick={() => toggle('audio')}
            className="w-full px-2.5 py-1.5 flex items-center justify-between text-[#cbd3df] hover:bg-[#1e222a] font-medium"
          >
            <span className="flex items-center gap-1.5">
              {openSections.audio ? <ChevronDown className="w-3.5 h-3.5 text-[#6f7989]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#6f7989]" />}
              <AudioLines className="w-3.5 h-3.5 text-[#22c55e]" />
              <span>Audio Takes</span>
            </span>
          </button>
          {openSections.audio && (
            <div className="pl-3 pr-1.5 pb-1 space-y-1">
              <button
                onClick={onImportAudio}
                className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded border border-dashed border-[#333a47] text-[11px] text-[#98a2b3] hover:text-white hover:border-[#f07b2f] transition-colors"
              >
                <Upload className="w-3 h-3" /> Import WAV / MP3
              </button>
              {audioClips.length === 0 ? (
                <p className="px-2 py-1 text-[10px] text-[#647082] leading-snug">
                  Arm a track in Playlist and press Record, or import an audio file.
                </p>
              ) : (
                audioClips.map((clip) => (
                  <div
                    key={clip.id}
                    className="flex items-center justify-between px-2 py-1 rounded hover:bg-[#1f242d] text-[#d5dce6]"
                  >
                    <div className="min-w-0">
                      <div className="truncate">{clip.name}</div>
                      <div className="text-[10px] font-mono text-[#6e7889]">
                        {clip.durationSec.toFixed(1)}s
                      </div>
                    </div>
                    <button
                      onClick={() => onPlaceAudioClip(clip.id)}
                      title="Drop audio clip onto Playlist"
                      className="p-1 rounded text-[#22c55e] hover:bg-[#2a303b]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Starter Templates */}
        <div>
          <button
            onClick={() => toggle('templates')}
            className="w-full px-2.5 py-1.5 flex items-center gap-1.5 text-[#cbd3df] hover:bg-[#1e222a] font-medium"
          >
            {openSections.templates ? <ChevronDown className="w-3.5 h-3.5 text-[#6f7989]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#6f7989]" />}
            <FolderKanban className="w-3.5 h-3.5 text-[#a855f7]" />
            <span>Starter Projects</span>
          </button>
          {openSections.templates && (
            <div className="pl-4 pr-2 pb-2 space-y-1">
              <button
                onClick={() => onLoadTemplate('trap')}
                className="w-full text-left px-2 py-1.5 rounded bg-[#1d2129] hover:bg-[#282e39] text-[#d5dce6] transition-colors"
              >
                Night Drive Trap (140)
              </button>
              <button
                onClick={() => onLoadTemplate('lofi')}
                className="w-full text-left px-2 py-1.5 rounded bg-[#1d2129] hover:bg-[#282e39] text-[#d5dce6] transition-colors"
              >
                Rainy Tape Lo-Fi (84)
              </button>
              <button
                onClick={() => onLoadTemplate('blank')}
                className="w-full text-left px-2 py-1.5 rounded bg-[#1d2129] hover:bg-[#282e39] text-[#98a2b3] transition-colors"
              >
                Empty Session (120)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Keyboard shortcut hint */}
      <div className="px-3 py-2 border-t border-[#232831] bg-[#121519] text-[10px] text-[#6f7a8b] space-y-0.5">
        <div className="flex justify-between"><span>Play / Pause</span><span className="font-mono text-[#98a2b3]">Space</span></div>
        <div className="flex justify-between"><span>MIDI Keys</span><span className="font-mono text-[#98a2b3]">Z–M / Q–U</span></div>
        <div className="flex justify-between"><span>Views</span><span className="font-mono text-[#98a2b3]">F5 F6 F7 F9</span></div>
      </div>
    </aside>
  );
};
