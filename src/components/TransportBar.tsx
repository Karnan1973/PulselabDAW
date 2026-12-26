import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Circle,
  Repeat,
  Download,
  Sliders,
  LayoutGrid,
  Piano,
  AlignLeft,
  PanelLeft,
  Volume2,
  FolderOpen,
  RotateCcw,
  Save,
  AudioWaveform,
  MonitorDown,
  FileJson,
  FileUp,
  Keyboard,
} from 'lucide-react';
import type { TransportMode, WorkspaceView } from '../types/daw';
import { audioEngine } from '../audio/engine';

interface TransportBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  isPlaying: boolean;
  isRecording: boolean;
  transportMode: TransportMode;
  bpm: number;
  swing: number;
  loopEnabled: boolean;
  metronomeEnabled: boolean;
  masterVolume: number;
  positionLabel: string;
  activeView: WorkspaceView;
  browserOpen: boolean;
  synthOpen: boolean;
  isExporting: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleRecord: () => void;
  onSetMode: (mode: TransportMode) => void;
  onChangeBpm: (bpm: number) => void;
  onChangeSwing: (swing: number) => void;
  onToggleLoop: () => void;
  onToggleMetronome: () => void;
  onChangeMasterVolume: (vol: number) => void;
  onSetView: (view: WorkspaceView) => void;
  onToggleBrowser: () => void;
  onToggleSynth: () => void;
  onExportWav: () => void;
  onSaveProject: () => void;
  onSaveProjectFile: () => void;
  onOpenProjectFile: () => void;
  onResetProject: () => void;
  onOpenFileImport: () => void;
  showInstallButton: boolean;
  isNativeInstallReady: boolean;
  onInstallClick: () => void;
  midiDevices: string[];
}

export const TransportBar: React.FC<TransportBarProps> = ({
  projectName,
  onRenameProject,
  isPlaying,
  isRecording,
  transportMode,
  bpm,
  swing,
  loopEnabled,
  metronomeEnabled,
  masterVolume,
  positionLabel,
  activeView,
  browserOpen,
  synthOpen,
  isExporting,
  onTogglePlay,
  onStop,
  onToggleRecord,
  onSetMode,
  onChangeBpm,
  onChangeSwing,
  onToggleLoop,
  onToggleMetronome,
  onChangeMasterVolume,
  onSetView,
  onToggleBrowser,
  onToggleSynth,
  onExportWav,
  onSaveProject,
  onSaveProjectFile,
  onOpenProjectFile,
  onResetProject,
  onOpenFileImport,
  showInstallButton,
  isNativeInstallReady,
  onInstallClick,
  midiDevices,
}) => {
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const [menuOpen, setMenuOpen] = useState(false);
  const bpmDragRef = useRef<{ y: number; start: number } | null>(null);

  useEffect(() => {
    setDraftName(projectName);
  }, [projectName]);

  // Mini live master oscilloscope
  useEffect(() => {
    let raf = 0;
    const render = () => {
      const canvas = scopeCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#0d0f13';
          ctx.fillRect(0, 0, w, h);

          // Center line
          ctx.strokeStyle = '#1e232b';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const data = audioEngine.getMasterWaveform();
          ctx.strokeStyle = isRecording ? '#f43f5e' : '#f07b2f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (data) {
            const slice = w / data.length;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              const y = h / 2 + v * (h * 0.44);
              if (i === 0) ctx.moveTo(0, y);
              else ctx.lineTo(i * slice, y);
            }
          } else {
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
          }
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [isRecording]);

  const viewTabs: Array<{ id: WorkspaceView; label: string; shortcut: string; icon: React.ReactNode }> = [
    { id: 'rack', label: 'Channel Rack', shortcut: 'F6', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'piano', label: 'Piano Roll', shortcut: 'F7', icon: <Piano className="w-3.5 h-3.5" /> },
    { id: 'playlist', label: 'Playlist', shortcut: 'F5', icon: <AlignLeft className="w-3.5 h-3.5" /> },
    { id: 'mixer', label: 'Mixer', shortcut: 'F9', icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="h-[54px] shrink-0 bg-[#181b20] border-b border-[#272c35] px-3 flex items-center justify-between gap-3 z-30">
      {/* Left Zone: Brand + Project + Menu */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          onClick={onToggleBrowser}
          title="Toggle Browser Sidebar"
          className={`p-1.5 rounded border transition-colors ${
            browserOpen
              ? 'bg-[#252a33] border-[#394150] text-[#f07b2f]'
              : 'bg-transparent border-transparent text-[#8e98a8] hover:text-[#e6ebf2] hover:bg-[#22262e]'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <svg width="20" height="20" viewBox="0 0 24 24" className="shrink-0" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="4" fill="#f07b2f" />
            <path d="M6 15.5V8.5M10 17V7M14 14.5V9.5M18 16.5V7.5" stroke="#111316" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <span className="text-[15px] font-bold tracking-tight text-[#f1f5f9]">PulseLab</span>
        </div>

        <span className="text-[#353c48] select-none hidden sm:inline">/</span>

        <div className="relative hidden sm:flex items-center">
          {editingName ? (
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => {
                setEditingName(false);
                if (draftName.trim()) onRenameProject(draftName.trim());
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setEditingName(false);
                  if (draftName.trim()) onRenameProject(draftName.trim());
                } else if (e.key === 'Escape') {
                  setEditingName(false);
                  setDraftName(projectName);
                }
              }}
              className="bg-[#0e1014] border border-[#f07b2f] rounded px-2 py-0.5 text-xs text-[#f1f5f9] w-36 focus:outline-none"
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              title="Click to rename project"
              className="text-xs font-medium text-[#b8c2d1] hover:text-white truncate max-w-[130px] whitespace-nowrap"
            >
              {projectName}
            </button>
          )}
        </div>

        {/* File Menu */}
        <div className="relative shrink-0">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="px-2 py-1 text-xs font-medium text-[#98a2b3] hover:text-[#f1f5f9] hover:bg-[#23272f] rounded transition-colors whitespace-nowrap"
          >
            File
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div className="absolute left-0 top-full mt-1 w-56 bg-[#1e2229] border border-[#323845] rounded-md shadow-xl py-1 z-50">
                <button
                  onClick={() => {
                    onSaveProject();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-[#dde3ec] hover:bg-[#2b313c] flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2">
                    <Save className="w-3.5 h-3.5 text-[#98a2b3]" /> Save Session
                  </span>
                  <span className="font-mono text-[10px] text-[#6d7789]">Ctrl+S</span>
                </button>
                <button
                  onClick={() => {
                    onSaveProjectFile();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-[#dde3ec] hover:bg-[#2b313c] flex items-center gap-2"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#98a2b3]" /> Save Project File (.json)
                </button>
                <button
                  onClick={() => {
                    onOpenProjectFile();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-[#dde3ec] hover:bg-[#2b313c] flex items-center gap-2"
                >
                  <FileUp className="w-3.5 h-3.5 text-[#98a2b3]" /> Open Project File
                </button>
                <button
                  onClick={() => {
                    onOpenFileImport();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-[#dde3ec] hover:bg-[#2b313c] flex items-center gap-2"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#98a2b3]" /> Import Audio File
                </button>
                <button
                  onClick={() => {
                    onExportWav();
                    setMenuOpen(false);
                  }}
                  disabled={isExporting}
                  className="w-full px-3 py-1.5 text-left text-xs text-[#dde3ec] hover:bg-[#2b313c] flex items-center justify-between gap-2 disabled:opacity-50"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-[#f07b2f]" /> {isExporting ? 'Rendering WAV...' : 'Export WAV'}
                  </span>
                  <span className="font-mono text-[10px] text-[#6d7789]">Ctrl+E</span>
                </button>
                {showInstallButton && (
                  <>
                    <div className="my-1 border-t border-[#2d333f]" />
                    <button
                      onClick={() => {
                        onInstallClick();
                        setMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs text-[#38bdf8] hover:bg-[#2b313c] flex items-center gap-2"
                    >
                      <MonitorDown className="w-3.5 h-3.5" /> {isNativeInstallReady ? 'Install Desktop App' : 'Windows PC App Guide'}
                    </button>
                  </>
                )}
                <div className="my-1 border-t border-[#2d333f]" />
                <div className="px-3 py-1.5 flex items-center gap-2 text-[11px] text-[#8490a2]">
                  <Keyboard className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {midiDevices.length > 0 ? `MIDI: ${midiDevices[0]}` : 'No USB MIDI connected'}
                  </span>
                </div>
                <div className="my-1 border-t border-[#2d333f]" />
                <button
                  onClick={() => {
                    onResetProject();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-[#f87171] hover:bg-[#2b313c] flex items-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Project
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Center Zone: Transport Controls + LCD Display */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Pattern / Song Mode Switch */}
        <div className="flex flex-col bg-[#101216] border border-[#2a2f3a] rounded overflow-hidden shrink-0">
          <button
            onClick={() => onSetMode('pattern')}
            className={`px-2 py-[2px] text-[9px] font-semibold tracking-wider transition-colors ${
              transportMode === 'pattern'
                ? 'bg-[#f07b2f] text-[#111316]'
                : 'text-[#6c7686] hover:text-[#cbd3df]'
            }`}
          >
            PAT
          </button>
          <button
            onClick={() => onSetMode('song')}
            className={`px-2 py-[2px] text-[9px] font-semibold tracking-wider transition-colors ${
              transportMode === 'song'
                ? 'bg-[#22c55e] text-[#111316]'
                : 'text-[#6c7686] hover:text-[#cbd3df]'
            }`}
          >
            SONG
          </button>
        </div>

        {/* Transport buttons */}
        <div className="flex items-center bg-[#121419] border border-[#2a2f3a] rounded p-0.5 gap-0.5">
          <button
            onClick={onTogglePlay}
            title="Play / Pause (Space)"
            className={`w-8 h-7 rounded flex items-center justify-center transition-colors ${
              isPlaying
                ? 'bg-[#22c55e] text-[#0b0e11]'
                : 'text-[#cbd3df] hover:bg-[#242933] hover:text-white'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
          </button>
          <button
            onClick={onStop}
            title="Stop"
            className="w-7 h-7 rounded flex items-center justify-center text-[#cbd3df] hover:bg-[#242933] hover:text-white transition-colors"
          >
            <Square className="w-3 h-3 fill-current" />
          </button>
          <button
            onClick={onToggleRecord}
            title="Record Audio (Armed track) / MIDI (R)"
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              isRecording
                ? 'bg-[#f43f5e] text-white'
                : 'text-[#f43f5e]/80 hover:bg-[#242933] hover:text-[#f43f5e]'
            }`}
          >
            <Circle className="w-3 h-3 fill-current" />
          </button>
        </div>

        {/* LCD Readout */}
        <div className="hidden md:flex items-center bg-[#0c0e12] border border-[#292f3a] rounded px-2.5 h-9 gap-3 shadow-inner">
          {/* BPM drag control */}
          <div
            className="flex flex-col items-start cursor-ns-resize select-none"
            title="Drag up/down or scroll to change tempo (BPM)"
            onPointerDown={(e) => {
              bpmDragRef.current = { y: e.clientY, start: bpm };
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!bpmDragRef.current) return;
              const dy = bpmDragRef.current.y - e.clientY;
              onChangeBpm(Math.max(60, Math.min(200, Math.round(bpmDragRef.current.start + dy * 0.5))));
            }}
            onPointerUp={(e) => {
              bpmDragRef.current = null;
              try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
            onWheel={(e) => {
              onChangeBpm(Math.max(60, Math.min(200, bpm + (e.deltaY < 0 ? 1 : -1))));
            }}
          >
            <span className="text-[8px] font-medium text-[#647082] leading-none">BPM</span>
            <span className="font-mono tabular-nums text-[15px] font-semibold text-[#f07b2f] leading-tight">
              {bpm.toString().padStart(3, '0')}
            </span>
          </div>

          <div className="w-px h-5 bg-[#20252e]" />

          {/* Swing */}
          <div
            className="flex flex-col items-start cursor-ns-resize select-none"
            title="Scroll to adjust step sequencer swing"
            onWheel={(e) => {
              const next = Math.max(0, Math.min(0.6, swing + (e.deltaY < 0 ? 0.02 : -0.02)));
              onChangeSwing(Number(next.toFixed(2)));
            }}
          >
            <span className="text-[8px] font-medium text-[#647082] leading-none">SWING</span>
            <span className="font-mono tabular-nums text-xs text-[#cbd3df] leading-tight">
              {Math.round(swing * 100)}%
            </span>
          </div>

          <div className="w-px h-5 bg-[#20252e]" />

          {/* Position Counter */}
          <div className="flex flex-col items-start min-w-[68px]">
            <span className="text-[8px] font-medium text-[#647082] leading-none">BAR:BEAT:STP</span>
            <span className="font-mono tabular-nums text-xs font-medium text-[#e2e8f0] leading-tight">
              {positionLabel}
            </span>
          </div>
        </div>

        {/* Loop & Metronome toggles */}
        <div className="hidden lg:flex items-center gap-1">
          <button
            onClick={onToggleLoop}
            title="Toggle Loop Playback"
            className={`px-2 h-7 rounded border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
              loopEnabled
                ? 'bg-[#2a2f3a] border-[#424a59] text-[#f07b2f]'
                : 'bg-transparent border-transparent text-[#6f7989] hover:text-[#cbd3df]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleMetronome}
            title="Toggle Metronome Click"
            className={`px-2 h-7 rounded border text-[11px] font-medium transition-colors whitespace-nowrap ${
              metronomeEnabled
                ? 'bg-[#2a2f3a] border-[#424a59] text-[#f07b2f]'
                : 'bg-transparent border-transparent text-[#6f7989] hover:text-[#cbd3df]'
            }`}
          >
            Click
          </button>
        </div>

        {/* Live Master Oscilloscope */}
        <canvas
          ref={scopeCanvasRef}
          width={96}
          height={32}
          className="hidden xl:block rounded border border-[#262b35] bg-[#0d0f13] shrink-0"
          title="Live Master Output Waveform"
        />
      </div>

      {/* Right Zone: Workspace Dock Switchers + Master Gain */}
      <div className="flex items-center gap-2 shrink-0">
        <nav className="flex items-center bg-[#121419] border border-[#2a2f3a] rounded p-0.5 gap-0.5">
          {viewTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onSetView(tab.id)}
              title={`${tab.label} (${tab.shortcut})`}
              className={`px-2.5 h-7 rounded text-[11px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                activeView === tab.id
                  ? 'bg-[#2b313c] text-[#f8fafc] shadow-sm'
                  : 'text-[#8490a2] hover:text-[#dde3ec] hover:bg-[#1e222a]'
              }`}
            >
              <span className={activeView === tab.id ? 'text-[#f07b2f]' : ''}>{tab.icon}</span>
              <span className="hidden lg:inline">{tab.label}</span>
            </button>
          ))}
        </nav>

        <button
          onClick={onToggleSynth}
          title="Toggle Virtual Instrument Rack"
          className={`px-2.5 h-8 rounded border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
            synthOpen
              ? 'bg-[#f07b2f]/15 border-[#f07b2f]/60 text-[#f07b2f]'
              : 'bg-[#1a1d24] border-[#2c323e] text-[#98a2b3] hover:text-white hover:border-[#3e4656]'
          }`}
        >
          <AudioWaveform className="w-3.5 h-3.5" />
          Synth
        </button>

        <div className="hidden xl:flex items-center gap-1.5 pl-1 border-l border-[#272c35]">
          <Volume2 className="w-3.5 h-3.5 text-[#8490a2]" />
          <input
            type="range"
            min={0}
            max={1.25}
            step={0.01}
            value={masterVolume}
            onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
            className="studio-slider w-16"
            title={`Master Output: ${Math.round(masterVolume * 100)}%`}
          />
        </div>

        {showInstallButton && (
          <button
            onClick={onInstallClick}
            title="Install PulseLab DAW on Windows PC"
            className="hidden sm:flex h-8 px-2.5 rounded border border-[#323a48] bg-[#1a1d24] hover:border-[#38bdf8] text-[#b8c4d4] hover:text-white text-[11px] font-medium items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <MonitorDown className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span className="hidden lg:inline">Install App</span>
          </button>
        )}

        <button
          id="pulselab-export-btn"
          onClick={onExportWav}
          disabled={isExporting}
          title="Render & Export WAV Mixdown (Ctrl+E)"
          className="h-8 px-3 rounded bg-[#f07b2f] hover:bg-[#ff8d40] active:bg-[#db6b22] text-[#111316] font-semibold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{isExporting ? 'Rendering' : 'Export'}</span>
        </button>
      </div>
    </header>
  );
};
