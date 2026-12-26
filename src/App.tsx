/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, MonitorDown, WifiOff } from 'lucide-react';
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
  SynthParams,
  TransportMode,
  WorkspaceView,
} from './types/daw';
import { CHANNEL_COLORS } from './types/daw';
import {
  createDemoProject,
  createEffectSlot,
  createEmptySteps,
  createTemplateProject,
  defaultSynthParams,
  INSTRUMENT_CATALOG,
} from './audio/presets';
import { audioEngine } from './audio/engine';
import { connectWebMidi } from './audio/midi';
import {
  computePeaks,
  loadAudioBlob,
  loadProjectFromLocalStorage,
  saveAudioBlob,
  saveProjectToLocalStorage,
  triggerDownload,
} from './audio/storage';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { TransportBar } from './components/TransportBar';
import { BrowserSidebar } from './components/BrowserSidebar';
import { ChannelRack } from './components/ChannelRack';
import { PianoRoll } from './components/PianoRoll';
import { Playlist } from './components/Playlist';
import { Mixer } from './components/Mixer';
import { SynthEditor } from './components/SynthEditor';

// Computer keyboard -> MIDI pitch mapping (FL Studio style 2-row layout)
const KEY_TO_MIDI: Record<string, number> = {
  // Lower octave C3..B3
  z: 48, s: 49, x: 50, d: 51, c: 52, v: 53, g: 54, b: 55, h: 56, n: 57, j: 58, m: 59,
  // Upper octave C4..B4
  q: 60, '2': 61, w: 62, '3': 63, e: 64, r: 65, '5': 66, t: 67, '6': 68, y: 69, '7': 70, u: 71,
  i: 72, '9': 73, o: 74, '0': 75, p: 76,
};

export function App() {
  const [project, setProject] = useState<ProjectData>(() => {
    return loadProjectFromLocalStorage() ?? createDemoProject();
  });

  const [activeView, setActiveView] = useState<WorkspaceView>('rack');
  const [transportMode, setTransportMode] = useState<TransportMode>('pattern');
  const [activePatternId, setActivePatternId] = useState<string>(() => project.patterns[0]?.id ?? 'pat-1');
  const [selectedChannelId, setSelectedChannelId] = useState<string>(() => project.channels[0]?.id ?? '');
  const [selectedMixerTrackId, setSelectedMixerTrackId] = useState<string>('insert-1');
  const [browserOpen, setBrowserOpen] = useState<boolean>(true);
  const [synthOpen, setSynthOpen] = useState<boolean>(false);
  const [addChannelOpen, setAddChannelOpen] = useState<boolean>(false);
  const [installModalOpen, setInstallModalOpen] = useState<boolean>(false);
  const [midiDevices, setMidiDevices] = useState<string[]>([]);

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTrackId, setRecordingTrackId] = useState<string | null>(null);
  const [recordingStartBar, setRecordingStartBar] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: 'info' | 'ok' | 'err' } | null>(null);

  // Playhead display state (updated smoothly via RAF)
  const [displayStep, setDisplayStep] = useState(0);
  const [displayBar, setDisplayBar] = useState(0);
  const [activeMidiPitches, setActiveMidiPitches] = useState<Set<number>>(new Set());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);

  // Latest state ref for lock-free audio scheduler
  const projectRef = useRef(project);
  projectRef.current = project;
  const activePatternIdRef = useRef(activePatternId);
  activePatternIdRef.current = activePatternId;
  const modeRef = useRef(transportMode);
  modeRef.current = transportMode;
  const selectedChannelIdRef = useRef(selectedChannelId);
  selectedChannelIdRef.current = selectedChannelId;
  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;

  // Scheduler timing refs
  const schedulerRef = useRef<number | null>(null);
  const nextStepTimeRef = useRef(0);
  const currentStepRef = useRef(0); // continuous 16th steps from start
  const isPlayingRef = useRef(false);
  const startAudioTimeRef = useRef(0);
  const startStepRef = useRef(0);

  // MediaRecorder refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micRafRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, kind: 'info' | 'ok' | 'err' = 'info') => {
    setToast({ msg, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 2800);
  }, []);

  // Ensure mixer buses stay synced with React state
  useEffect(() => {
    audioEngine.syncMixer(project.mixerTracks, project.masterVolume);
  }, [project.mixerTracks, project.masterVolume]);

  // Auto-save project metadata to localStorage (debounced)
  useEffect(() => {
    const id = setTimeout(() => saveProjectToLocalStorage(project), 450);
    return () => clearTimeout(id);
  }, [project]);

  // Hydrate persisted audio clips from IndexedDB on initial mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const clip of project.audioClips) {
        if (audioEngine.hasAudioBuffer(clip.id)) continue;
        const blob = await loadAudioBlob(clip.id);
        if (blob && !cancelled) {
          try {
            await audioEngine.registerAudioBlob(clip.id, blob);
          } catch {
            // ignore corrupted blob
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Helper to get active pattern safely
  const activePattern =
    project.patterns.find((p) => p.id === activePatternId) ?? project.patterns[0];

  // Schedule a single 16th-note step in audio time
  const scheduleStep = useCallback((absStep: number, when: number) => {
    const proj = projectRef.current;
    const stepSec = 60 / proj.bpm / 4;
    const barSec = stepSec * 16;
    const mode = modeRef.current;
    const hasSoloCh = proj.channels.some((c) => c.solo);
    const isChAudible = (ch: Channel) => (hasSoloCh ? ch.solo && !ch.muted : !ch.muted);

    // Metronome click on every beat (quarter note)
    if (proj.metronomeEnabled && absStep % 4 === 0) {
      audioEngine.triggerMetronome(absStep % 16 === 0, when);
    }

    const triggerPatternStep = (pat: Pattern, localStep: number) => {
      const swingOffset = localStep % 2 === 1 ? proj.swing * stepSec : 0;
      const t = when + swingOffset;

      for (const ch of proj.channels) {
        if (!isChAudible(ch)) continue;
        const cells = pat.steps[ch.id];
        if (!cells) continue;
        const cell = cells[localStep];
        if (cell?.active) {
          audioEngine.triggerNote(ch, 60 + (cell.pitchOffset ?? 0), cell.velocity, stepSec * 0.9, t);
        }
      }

      // Trigger Piano Roll notes that fall inside [localStep, localStep + 1)
      for (const note of pat.notes) {
        if (note.startStep >= localStep && note.startStep < localStep + 1) {
          const ch = proj.channels.find((c) => c.id === note.channelId);
          if (!ch || !isChAudible(ch)) continue;
          const fracOffset = (note.startStep - localStep) * stepSec;
          const durSec = Math.max(0.05, note.durationSteps * stepSec);
          audioEngine.triggerNote(ch, note.pitch, note.velocity, durSec, t + fracOffset);
        }
      }
    };

    if (mode === 'pattern') {
      const pat = proj.patterns.find((p) => p.id === activePatternIdRef.current) ?? proj.patterns[0];
      if (!pat) return;
      const localStep = absStep % pat.lengthSteps;
      triggerPatternStep(pat, localStep);
    } else {
      const absBar = absStep / 16;
      const hasSoloTrack = proj.playlistTracks.some((t) => t.solo);
      for (const clip of proj.playlistClips) {
        const track = proj.playlistTracks.find((t) => t.id === clip.trackId);
        if (!track) continue;
        const trackAudible = hasSoloTrack ? track.solo && !track.muted : !track.muted;
        if (!trackAudible) continue;

        if (clip.kind === 'pattern' && clip.patternId) {
          if (absBar >= clip.startBar - 0.0001 && absBar < clip.startBar + clip.lengthBars - 0.0001) {
            const pat = proj.patterns.find((p) => p.id === clip.patternId);
            if (!pat) continue;
            const localStep = Math.round((absBar - clip.startBar) * 16) % pat.lengthSteps;
            triggerPatternStep(pat, localStep);
          }
        } else if (clip.kind === 'audio' && clip.audioClipId) {
          // Trigger audio clip exactly on its starting step
          const clipStartStep = Math.round(clip.startBar * 16);
          if (absStep === clipStartStep) {
            audioEngine.scheduleAudioClip(
              clip.audioClipId,
              track.mixerTrackId,
              when,
              clip.offsetSec ?? 0,
              clip.lengthBars * barSec,
              track.volume * (clip.gain ?? 1)
            );
          }
        }
      }
    }
  }, []);

  const stopPlayback = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (schedulerRef.current !== null) {
      window.clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    }
    audioEngine.stopScheduledAudioClips();
    audioEngine.releaseAllVoices();
  }, []);

  const startPlayback = useCallback(
    (fromStep?: number) => {
      const ctx = audioEngine.ensureContext();
      audioEngine.syncMixer(projectRef.current.mixerTracks, projectRef.current.masterVolume);

      const startStep = fromStep !== undefined ? Math.floor(fromStep) : Math.floor(currentStepRef.current);
      currentStepRef.current = startStep;
      startStepRef.current = startStep;
      startAudioTimeRef.current = ctx.currentTime + 0.03;
      nextStepTimeRef.current = startAudioTimeRef.current;

      isPlayingRef.current = true;
      setIsPlaying(true);

      // Handle audio clips starting in the middle if SONG mode
      if (modeRef.current === 'song' && startStep > 0) {
        const proj = projectRef.current;
        const stepSec = 60 / proj.bpm / 4;
        const barSec = stepSec * 16;
        const startBar = startStep / 16;
        const hasSoloTrack = proj.playlistTracks.some((t) => t.solo);
        for (const clip of proj.playlistClips) {
          if (clip.kind !== 'audio' || !clip.audioClipId) continue;
          const track = proj.playlistTracks.find((t) => t.id === clip.trackId);
          if (!track) continue;
          if (!(hasSoloTrack ? track.solo && !track.muted : !track.muted)) continue;
          if (startBar > clip.startBar && startBar < clip.startBar + clip.lengthBars) {
            const elapsedSec = (startBar - clip.startBar) * barSec;
            const remainingSec = (clip.startBar + clip.lengthBars - startBar) * barSec;
            audioEngine.scheduleAudioClip(
              clip.audioClipId,
              track.mixerTrackId,
              startAudioTimeRef.current,
              (clip.offsetSec ?? 0) + elapsedSec,
              remainingSec,
              track.volume * (clip.gain ?? 1)
            );
          }
        }
      }

      if (schedulerRef.current !== null) window.clearInterval(schedulerRef.current);

      schedulerRef.current = window.setInterval(() => {
        if (!isPlayingRef.current) return;
        const proj = projectRef.current;
        const stepSec = 60 / proj.bpm / 4;
        const now = audioEngine.getCurrentTime();
        const lookahead = 0.11;

        while (nextStepTimeRef.current < now + lookahead) {
          let stepToPlay = currentStepRef.current;
          if (modeRef.current === 'pattern') {
            const pat = proj.patterns.find((p) => p.id === activePatternIdRef.current) ?? proj.patterns[0];
            if (pat && stepToPlay >= pat.lengthSteps) {
              if (proj.loopEnabled) {
                stepToPlay = 0;
                currentStepRef.current = 0;
              } else {
                stopPlayback();
                return;
              }
            }
          } else {
            const loopEndStep = Math.max(16, (proj.loopRangeBars[1] || proj.totalBars) * 16);
            if (stepToPlay >= loopEndStep) {
              if (proj.loopEnabled) {
                stepToPlay = Math.max(0, proj.loopRangeBars[0] * 16);
                currentStepRef.current = stepToPlay;
              } else {
                stopPlayback();
                return;
              }
            }
          }

          scheduleStep(stepToPlay, nextStepTimeRef.current);
          nextStepTimeRef.current += stepSec;
          currentStepRef.current += 1;
        }
      }, 25);
    },
    [scheduleStep, stopPlayback]
  );

  // Smooth visual playhead RAF updater
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (isPlayingRef.current) {
        const proj = projectRef.current;
        const stepSec = 60 / proj.bpm / 4;
        const stepNow = Math.max(0, currentStepRef.current - (nextStepTimeRef.current - audioEngine.getCurrentTime()) / stepSec);
        const pat = proj.patterns.find((p) => p.id === activePatternIdRef.current) ?? proj.patterns[0];
        if (modeRef.current === 'pattern' && pat) {
          setDisplayStep(((stepNow % pat.lengthSteps) + pat.lengthSteps) % pat.lengthSteps);
          setDisplayBar(stepNow / 16);
        } else {
          setDisplayBar(stepNow / 16);
          setDisplayStep(stepNow % (pat?.lengthSteps ?? 16));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Stop playback & mic cleanly on unmount
  useEffect(() => {
    return () => {
      if (schedulerRef.current !== null) window.clearInterval(schedulerRef.current);
      if (micRafRef.current !== null) cancelAnimationFrame(micRafRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Manage live microphone level monitor whenever any track is armed
  const anyTrackArmed = project.playlistTracks.some((t) => t.armed);
  useEffect(() => {
    if (!anyTrackArmed) {
      if (micRafRef.current !== null) {
        cancelAnimationFrame(micRafRef.current);
        micRafRef.current = null;
      }
      if (!isRecording) {
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
        micAnalyserRef.current = null;
      }
      setMicLevel(0);
      return;
    }

    let cancelled = false;
    (async () => {
      if (micStreamRef.current) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = stream;
        const ctx = audioEngine.ensureContext();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        micAnalyserRef.current = analyser;
        const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

        const poll = () => {
          if (!micAnalyserRef.current) return;
          micAnalyserRef.current.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const v = Math.abs((data[i] - 128) / 128);
            if (v > peak) peak = v;
          }
          setMicLevel(Math.min(1, peak * 2.2));
          micRafRef.current = requestAnimationFrame(poll);
        };
        poll();
      } catch {
        showToast('Microphone access denied. Please allow mic permissions to record audio.', 'err');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [anyTrackArmed, isRecording, showToast]);

  const stopAudioRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingTrackId(null);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      if (isRecordingRef.current) stopAudioRecording();
      stopPlayback();
    } else {
      startPlayback();
    }
  }, [startPlayback, stopAudioRecording, stopPlayback]);

  const handleStop = useCallback(() => {
    if (isRecordingRef.current) stopAudioRecording();
    stopPlayback();
    currentStepRef.current = 0;
    setDisplayStep(0);
    setDisplayBar(0);
  }, [stopAudioRecording, stopPlayback]);

  const handleToggleRecord = useCallback(async () => {
    if (isRecordingRef.current) {
      stopAudioRecording();
      showToast('Recording saved', 'ok');
      return;
    }

    const armedTrack = projectRef.current.playlistTracks.find((t) => t.armed);
    if (!armedTrack) {
      // No audio track armed: toggle MIDI overdub recording mode
      setIsRecording(true);
      if (!isPlayingRef.current) startPlayback();
      showToast('MIDI overdub armed — play Z–M or Q–U keys to record into Piano Roll', 'info');
      return;
    }

    try {
      let stream = micStreamRef.current;
      if (!stream) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
      }

      const startBarNow = transportMode === 'song' ? currentStepRef.current / 16 : 0;
      if (transportMode !== 'song') setTransportMode('song');

      mediaChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      const trackId = armedTrack.id;
      const trackColor = armedTrack.color;
      const bpmNow = projectRef.current.bpm;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(mediaChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        const assetId = `aud-${Date.now()}`;
        try {
          const decoded = await audioEngine.registerAudioBlob(assetId, blob);
          await saveAudioBlob(assetId, blob);
          const peaks = computePeaks(decoded, 120);
          const barSec = (60 / bpmNow) * 4;
          const lenBars = Math.max(0.5, decoded.duration / barSec);

          setProject((prev) => {
            const count = prev.audioClips.length + 1;
            const name = `Take ${count}`;
            return {
              ...prev,
              audioClips: [
                ...prev.audioClips,
                {
                  id: assetId,
                  name,
                  durationSec: decoded.duration,
                  sampleRate: decoded.sampleRate,
                  peaks,
                  createdAt: Date.now(),
                },
              ],
              playlistClips: [
                ...prev.playlistClips,
                {
                  id: `clip-aud-${Date.now()}`,
                  trackId,
                  kind: 'audio',
                  audioClipId: assetId,
                  name,
                  color: trackColor,
                  startBar: Math.max(0, startBarNow),
                  lengthBars: lenBars,
                  offsetSec: 0,
                  gain: 1,
                },
              ],
            };
          });
          showToast(`Recorded ${decoded.duration.toFixed(1)}s take onto timeline`, 'ok');
        } catch {
          showToast('Could not decode recorded audio', 'err');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingTrackId(trackId);
      setRecordingStartBar(startBarNow);
      setIsRecording(true);
      if (!isPlayingRef.current) startPlayback(startBarNow * 16);
      showToast(`Recording audio on ${armedTrack.name}`, 'info');
    } catch {
      showToast('Microphone permission required to record audio', 'err');
    }
  }, [showToast, startPlayback, stopAudioRecording, transportMode]);

  // Global keyboard shortcuts & Live MIDI Computer Keyboard
  useEffect(() => {
    const heldKeys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        setActiveView('playlist');
        return;
      }
      if (e.key === 'F6') {
        e.preventDefault();
        setActiveView('rack');
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        setActiveView('piano');
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        setActiveView('mixer');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveProjectToLocalStorage(projectRef.current);
        showToast('Project saved locally', 'ok');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        document.getElementById('pulselab-export-btn')?.click();
        return;
      }

      const k = e.key.toLowerCase();
      if (k === 'r' && !e.metaKey && !e.ctrlKey && !KEY_TO_MIDI[k]) {
        handleToggleRecord();
        return;
      }

      const midi = KEY_TO_MIDI[k];
      if (midi !== undefined && !e.metaKey && !e.ctrlKey && !heldKeys.has(k)) {
        heldKeys.add(k);
        const ch = projectRef.current.channels.find((c) => c.id === selectedChannelIdRef.current);
        if (ch) {
          audioEngine.noteOn(`kbd-${k}`, ch, midi, 0.85);
          setActiveMidiPitches((prev) => new Set([...prev, midi]));

          // If MIDI overdub recording (no mic recorder active)
          if (isRecordingRef.current && !mediaRecorderRef.current && isPlayingRef.current) {
            const patId = activePatternIdRef.current;
            const pat = projectRef.current.patterns.find((p) => p.id === patId);
            if (pat) {
              const stepPos = Math.round(((currentStepRef.current % pat.lengthSteps) * 2)) / 2;
              const newNote: MidiNote = {
                id: `rec-${Date.now()}-${midi}`,
                channelId: ch.id,
                pitch: midi,
                startStep: Math.max(0, stepPos),
                durationSteps: 1.5,
                velocity: 0.85,
              };
              setProject((prev) => ({
                ...prev,
                patterns: prev.patterns.map((p) =>
                  p.id === patId ? { ...p, notes: [...p.notes, newNote] } : p
                ),
              }));
            }
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const midi = KEY_TO_MIDI[k];
      if (midi !== undefined && heldKeys.has(k)) {
        heldKeys.delete(k);
        audioEngine.noteOff(`kbd-${k}`);
        setActiveMidiPitches((prev) => {
          const next = new Set(prev);
          next.delete(midi);
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleTogglePlay, handleToggleRecord, showToast]);

  // Connect plug-and-play USB MIDI hardware keyboards on Windows PC
  useEffect(() => {
    let cleanup: (() => void) | null = null;
    let active = true;
    connectWebMidi({
      onNoteOn: (pitch, velocity) => {
        const ch = projectRef.current.channels.find((c) => c.id === selectedChannelIdRef.current);
        if (!ch) return;
        audioEngine.noteOn(`midi-${pitch}`, ch, pitch, velocity);
        setActiveMidiPitches((prev) => new Set([...prev, pitch]));

        if (isRecordingRef.current && !mediaRecorderRef.current && isPlayingRef.current) {
          const patId = activePatternIdRef.current;
          const pat = projectRef.current.patterns.find((p) => p.id === patId);
          if (pat) {
            const stepPos = Math.round(((currentStepRef.current % pat.lengthSteps) * 2)) / 2;
            const newNote: MidiNote = {
              id: `midi-${Date.now()}-${pitch}`,
              channelId: ch.id,
              pitch,
              startStep: Math.max(0, stepPos),
              durationSteps: 1.5,
              velocity,
            };
            setProject((prev) => ({
              ...prev,
              patterns: prev.patterns.map((p) =>
                p.id === patId ? { ...p, notes: [...p.notes, newNote] } : p
              ),
            }));
          }
        }
      },
      onNoteOff: (pitch) => {
        audioEngine.noteOff(`midi-${pitch}`);
        setActiveMidiPitches((prev) => {
          const next = new Set(prev);
          next.delete(pitch);
          return next;
        });
      },
      onDeviceChange: (names) => {
        if (active) setMidiDevices(names);
      },
    }).then((fn) => {
      if (active) cleanup = fn;
      else fn();
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, []);

  // Project mutators
  const updateChannel = (id: string, patch: Partial<Channel>) => {
    setProject((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const updateChannelSynth = (channelId: string, patch: Partial<SynthParams>) => {
    setProject((prev) => ({
      ...prev,
      channels: prev.channels.map((c) =>
        c.id === channelId ? { ...c, synth: { ...c.synth, ...patch } } : c
      ),
    }));
  };

  const addChannel = (kind: InstrumentKind, name: string, color: string) => {
    const id = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const defaultMixer =
      kind === 'drum-kick'
        ? 'insert-1'
        : kind === 'drum-snare' || kind === 'drum-clap'
          ? 'insert-2'
          : kind.startsWith('drum-')
            ? 'insert-3'
            : kind === 'synth-acid'
              ? 'insert-4'
              : kind === 'synth-fm'
                ? 'insert-5'
                : kind === 'synth-pad'
                  ? 'insert-7'
                  : 'insert-6';

    const newCh: Channel = {
      id,
      name,
      color,
      kind,
      volume: kind.startsWith('drum-') ? 0.85 : 0.72,
      pan: 0,
      muted: false,
      solo: false,
      mixerTrackId: defaultMixer,
      synth: defaultSynthParams(kind),
    };
    setProject((prev) => ({ ...prev, channels: [...prev.channels, newCh] }));
    setSelectedChannelId(id);
    audioEngine.triggerNote(newCh, 60, 0.85, 0.35);
    showToast(`Added ${name}`, 'ok');
  };

  const deleteChannel = (id: string) => {
    setProject((prev) => {
      if (prev.channels.length <= 1) return prev;
      return {
        ...prev,
        channels: prev.channels.filter((c) => c.id !== id),
      };
    });
  };

  const toggleStep = (channelId: string, stepIndex: number, forceValue?: boolean) => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePatternId) return pat;
        const existing = pat.steps[channelId] ? [...pat.steps[channelId]] : createEmptySteps(pat.lengthSteps);
        while (existing.length < pat.lengthSteps) {
          existing.push({ active: false, velocity: 0.82, pitchOffset: 0 });
        }
        const nextVal = forceValue !== undefined ? forceValue : !existing[stepIndex].active;
        existing[stepIndex] = { ...existing[stepIndex], active: nextVal };
        return { ...pat, steps: { ...pat.steps, [channelId]: existing } };
      }),
    }));
  };

  const setStepVelocity = (channelId: string, stepIndex: number, velocity: number) => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePatternId) return pat;
        const existing = pat.steps[channelId] ? [...pat.steps[channelId]] : createEmptySteps(pat.lengthSteps);
        if (!existing[stepIndex]) return pat;
        existing[stepIndex] = { ...existing[stepIndex], velocity };
        return { ...pat, steps: { ...pat.steps, [channelId]: existing } };
      }),
    }));
  };

  const fillEvery = (channelId: string, interval: number) => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePatternId) return pat;
        const next = createEmptySteps(pat.lengthSteps);
        for (let i = 0; i < pat.lengthSteps; i += interval) {
          next[i].active = true;
          next[i].velocity = 0.85;
        }
        return { ...pat, steps: { ...pat.steps, [channelId]: next } };
      }),
    }));
  };

  const updatePatternNotes = (patternId: string, notes: MidiNote[]) => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((p) => (p.id === patternId ? { ...p, notes } : p)),
    }));
  };

  const convertStepsToNotes = (channelId: string) => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((pat) => {
        if (pat.id !== activePatternId) return pat;
        const cells = pat.steps[channelId] ?? [];
        const converted: MidiNote[] = [];
        cells.forEach((cell, idx) => {
          if (cell.active) {
            converted.push({
              id: `conv-${channelId}-${idx}-${Date.now()}`,
              channelId,
              pitch: 60 + (cell.pitchOffset ?? 0),
              startStep: idx,
              durationSteps: 1,
              velocity: cell.velocity,
            });
          }
        });
        return {
          ...pat,
          steps: { ...pat.steps, [channelId]: createEmptySteps(pat.lengthSteps) },
          notes: [...pat.notes.filter((n) => n.channelId !== channelId), ...converted],
        };
      }),
    }));
    showToast('Converted steps to Piano Roll notes', 'ok');
  };

  const newPattern = () => {
    const id = `pat-${Date.now()}`;
    const idx = project.patterns.length;
    const pat: Pattern = {
      id,
      name: `Pattern ${idx + 1}`,
      color: CHANNEL_COLORS[idx % CHANNEL_COLORS.length],
      stepsPerBar: 16,
      lengthSteps: 16,
      steps: {},
      notes: [],
    };
    setProject((prev) => ({ ...prev, patterns: [...prev.patterns, pat] }));
    setActivePatternId(id);
  };

  const clonePattern = () => {
    const id = `pat-${Date.now()}`;
    const cloned: Pattern = {
      ...activePattern,
      id,
      name: `${activePattern.name} (Copy)`,
      steps: JSON.parse(JSON.stringify(activePattern.steps)),
      notes: activePattern.notes.map((n) => ({ ...n, id: `c-${Math.random().toString(36).slice(2, 8)}` })),
    };
    setProject((prev) => ({ ...prev, patterns: [...prev.patterns, cloned] }));
    setActivePatternId(id);
  };

  const setPatternLength = (len: number) => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((p) => (p.id === activePatternId ? { ...p, lengthSteps: len } : p)),
    }));
  };

  const clearPattern = () => {
    setProject((prev) => ({
      ...prev,
      patterns: prev.patterns.map((p) =>
        p.id === activePatternId ? { ...p, steps: {}, notes: [] } : p
      ),
    }));
    showToast('Pattern cleared', 'info');
  };

  // Playlist mutators
  const addPlaylistTrack = () => {
    const idx = project.playlistTracks.length;
    const tr: PlaylistTrack = {
      id: `tr-${Date.now()}`,
      name: `Track ${idx + 1}`,
      color: CHANNEL_COLORS[idx % CHANNEL_COLORS.length],
      volume: 1,
      pan: 0,
      muted: false,
      solo: false,
      armed: false,
      mixerTrackId: 'insert-8',
    };
    setProject((prev) => ({ ...prev, playlistTracks: [...prev.playlistTracks, tr] }));
  };

  const updatePlaylistTrack = (id: string, patch: Partial<PlaylistTrack>) => {
    setProject((prev) => ({
      ...prev,
      playlistTracks: prev.playlistTracks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const deletePlaylistTrack = (id: string) => {
    setProject((prev) => {
      if (prev.playlistTracks.length <= 1) return prev;
      return {
        ...prev,
        playlistTracks: prev.playlistTracks.filter((t) => t.id !== id),
        playlistClips: prev.playlistClips.filter((c) => c.trackId !== id),
      };
    });
  };

  const addPlaylistClip = (clip: PlaylistClip) => {
    setProject((prev) => ({ ...prev, playlistClips: [...prev.playlistClips, clip] }));
  };

  const updatePlaylistClip = (id: string, patch: Partial<PlaylistClip>) => {
    setProject((prev) => ({
      ...prev,
      playlistClips: prev.playlistClips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const deletePlaylistClip = (id: string) => {
    setProject((prev) => ({
      ...prev,
      playlistClips: prev.playlistClips.filter((c) => c.id !== id),
    }));
  };

  // Mixer mutators
  const updateMixerTrack = (id: string, patch: Partial<MixerTrack>) => {
    setProject((prev) => ({
      ...prev,
      mixerTracks: prev.mixerTracks.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const addEffect = (trackId: string, type: EffectType) => {
    const slot = createEffectSlot(type);
    setProject((prev) => ({
      ...prev,
      mixerTracks: prev.mixerTracks.map((m) =>
        m.id === trackId ? { ...m, effects: [...m.effects, slot] } : m
      ),
    }));
  };

  const updateEffect = (trackId: string, effectId: string, patch: Partial<EffectSlot>) => {
    setProject((prev) => ({
      ...prev,
      mixerTracks: prev.mixerTracks.map((m) =>
        m.id === trackId
          ? {
              ...m,
              effects: m.effects.map((fx) => (fx.id === effectId ? { ...fx, ...patch } : fx)),
            }
          : m
      ),
    }));
  };

  const removeEffect = (trackId: string, effectId: string) => {
    setProject((prev) => ({
      ...prev,
      mixerTracks: prev.mixerTracks.map((m) =>
        m.id === trackId ? { ...m, effects: m.effects.filter((fx) => fx.id !== effectId) } : m
      ),
    }));
  };

  const moveEffect = (trackId: string, effectId: string, direction: -1 | 1) => {
    setProject((prev) => ({
      ...prev,
      mixerTracks: prev.mixerTracks.map((m) => {
        if (m.id !== trackId) return m;
        const idx = m.effects.findIndex((f) => f.id === effectId);
        const nextIdx = idx + direction;
        if (idx < 0 || nextIdx < 0 || nextIdx >= m.effects.length) return m;
        const copy = [...m.effects];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...m, effects: copy };
      }),
    }));
  };

  // Audio file import handler
  const handleFileImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const assetId = `imp-${Date.now()}`;
      const decoded = await audioEngine.registerAudioBlob(assetId, file);
      await saveAudioBlob(assetId, file);
      const peaks = computePeaks(decoded, 120);
      const barSec = (60 / project.bpm) * 4;
      const lenBars = Math.max(0.5, decoded.duration / barSec);
      const targetTrack = project.playlistTracks.find((t) => t.armed) ?? project.playlistTracks[project.playlistTracks.length - 1];

      setProject((prev) => ({
        ...prev,
        audioClips: [
          ...prev.audioClips,
          {
            id: assetId,
            name: file.name.replace(/\.[^.]+$/, ''),
            durationSec: decoded.duration,
            sampleRate: decoded.sampleRate,
            peaks,
            createdAt: Date.now(),
          },
        ],
        playlistClips: targetTrack
          ? [
              ...prev.playlistClips,
              {
                id: `clip-imp-${Date.now()}`,
                trackId: targetTrack.id,
                kind: 'audio',
                audioClipId: assetId,
                name: file.name.replace(/\.[^.]+$/, ''),
                color: '#22c55e',
                startBar: 0,
                lengthBars: lenBars,
                offsetSec: 0,
                gain: 1,
              },
            ]
          : prev.playlistClips,
      }));
      setActiveView('playlist');
      setTransportMode('song');
      showToast(`Imported "${file.name}" onto Playlist`, 'ok');
    } catch {
      showToast('Could not load audio file. Try WAV, MP3, or OGG.', 'err');
    }
  };

  // WAV Mixdown Export
  const handleExportWav = async () => {
    setIsExporting(true);
    showToast(`Rendering ${transportMode === 'song' ? 'Song' : 'Pattern'} to 16-bit WAV...`, 'info');
    try {
      const wavBlob = await audioEngine.renderWavMixdown(project, transportMode, activePatternId);
      const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      triggerDownload(wavBlob, `${safeName}-${transportMode}.wav`);
      showToast('WAV mixdown exported', 'ok');
    } catch {
      showToast('Audio export failed', 'err');
    } finally {
      setIsExporting(false);
    }
  };

  // Save & Open Project File (.pulselab.json) for Windows Explorer
  const handleSaveProjectFile = () => {
    const clean: ProjectData = {
      ...project,
      audioClips: project.audioClips.map((c) => ({ ...c, sourceUrl: undefined })),
      updatedAt: Date.now(),
    };
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(blob, `${safeName}.pulselab.json`);
    showToast(`Saved ${safeName}.pulselab.json`, 'ok');
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProjectData;
      if (!parsed || !Array.isArray(parsed.channels) || !Array.isArray(parsed.patterns) || parsed.patterns.length === 0) {
        showToast('Invalid PulseLab project file', 'err');
        return;
      }
      stopPlayback();
      setProject(parsed);
      setActivePatternId(parsed.patterns[0].id);
      if (parsed.channels[0]) setSelectedChannelId(parsed.channels[0].id);
      currentStepRef.current = 0;
      setDisplayStep(0);
      setDisplayBar(0);
      showToast(`Opened "${parsed.name}"`, 'ok');
    } catch {
      showToast('Could not read project file', 'err');
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) showToast('PulseLab DAW installed on Windows PC', 'ok');
    } else {
      setInstallModalOpen(true);
    }
  };

  const handleLoadTemplate = (template: 'trap' | 'lofi' | 'blank') => {
    stopPlayback();
    const next = createTemplateProject(template);
    setProject(next);
    setActivePatternId(next.patterns[0].id);
    setSelectedChannelId(next.channels[0].id);
    currentStepRef.current = 0;
    setDisplayStep(0);
    setDisplayBar(0);
    showToast(`Loaded "${next.name}"`, 'ok');
  };

  const handleAuditionInstrument = (kind: InstrumentKind) => {
    const tempCh: Channel = {
      id: 'preview',
      name: 'Preview',
      color: '#f07b2f',
      kind,
      volume: 0.8,
      pan: 0,
      muted: false,
      solo: false,
      mixerTrackId: 'master',
      synth: defaultSynthParams(kind),
    };
    audioEngine.triggerNote(tempCh, kind.startsWith('drum-') ? 60 : 60, 0.85, 0.4);
  };

  const selectedChannel = project.channels.find((c) => c.id === selectedChannelId) ?? project.channels[0];

  // Format LCD Bar:Beat:Step readout
  const activeStepFloat = transportMode === 'song' ? displayBar * 16 : displayStep;
  const lcdBar = Math.floor(activeStepFloat / 16) + 1;
  const lcdBeat = (Math.floor(activeStepFloat / 4) % 4) + 1;
  const lcdStep = (Math.floor(activeStepFloat) % 4) + 1;
  const positionLabel = `${lcdBar.toString().padStart(2, '0')}:${lcdBeat}:${lcdStep}`;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#111316] text-[#e6ebf2] overflow-hidden">
      {/* Hidden audio file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleFileImportChange}
      />
      {/* Hidden project JSON file input */}
      <input
        ref={projectFileInputRef}
        type="file"
        accept=".json,.pulselab.json,application/json"
        className="hidden"
        onChange={handleOpenProjectFile}
      />

      {/* Top Transport & Workspace Toolbar */}
      <TransportBar
        projectName={project.name}
        onRenameProject={(name) => setProject((p) => ({ ...p, name }))}
        isPlaying={isPlaying}
        isRecording={isRecording}
        transportMode={transportMode}
        bpm={project.bpm}
        swing={project.swing}
        loopEnabled={project.loopEnabled}
        metronomeEnabled={project.metronomeEnabled}
        masterVolume={project.masterVolume}
        positionLabel={positionLabel}
        activeView={activeView}
        browserOpen={browserOpen}
        synthOpen={synthOpen}
        isExporting={isExporting}
        onTogglePlay={handleTogglePlay}
        onStop={handleStop}
        onToggleRecord={handleToggleRecord}
        onSetMode={setTransportMode}
        onChangeBpm={(bpm) => setProject((p) => ({ ...p, bpm }))}
        onChangeSwing={(swing) => setProject((p) => ({ ...p, swing }))}
        onToggleLoop={() => setProject((p) => ({ ...p, loopEnabled: !p.loopEnabled }))}
        onToggleMetronome={() => setProject((p) => ({ ...p, metronomeEnabled: !p.metronomeEnabled }))}
        onChangeMasterVolume={(masterVolume) => setProject((p) => ({ ...p, masterVolume }))}
        onSetView={setActiveView}
        onToggleBrowser={() => setBrowserOpen((o) => !o)}
        onToggleSynth={() => setSynthOpen((o) => !o)}
        onExportWav={handleExportWav}
        onSaveProject={() => {
          saveProjectToLocalStorage(project);
          showToast('Project saved locally', 'ok');
        }}
        onSaveProjectFile={handleSaveProjectFile}
        onOpenProjectFile={() => projectFileInputRef.current?.click()}
        onResetProject={() => {
          stopPlayback();
          const demo = createDemoProject();
          setProject(demo);
          setActivePatternId(demo.patterns[0].id);
          setSelectedChannelId(demo.channels[0].id);
          showToast('Reset to Midnight Groove demo', 'info');
        }}
        onOpenFileImport={() => fileInputRef.current?.click()}
        showInstallButton={!isInstalled}
        isNativeInstallReady={isInstallable}
        onInstallClick={handleInstallClick}
        midiDevices={midiDevices}
      />

      {/* Main Studio Body */}
      <div className="flex-1 flex overflow-hidden">
        {browserOpen && (
          <BrowserSidebar
            patterns={project.patterns}
            activePatternId={activePatternId}
            audioClips={project.audioClips}
            onAddChannel={addChannel}
            onAuditionInstrument={handleAuditionInstrument}
            onSelectPattern={(id) => {
              setActivePatternId(id);
              setTransportMode('pattern');
            }}
            onLoadTemplate={handleLoadTemplate}
            onImportAudio={() => fileInputRef.current?.click()}
            onPlaceAudioClip={(assetId) => {
              const asset = project.audioClips.find((a) => a.id === assetId);
              if (!asset) return;
              const targetTrack = project.playlistTracks[project.playlistTracks.length - 1];
              const barSec = (60 / project.bpm) * 4;
              addPlaylistClip({
                id: `clip-aud-${Date.now()}`,
                trackId: targetTrack.id,
                kind: 'audio',
                audioClipId: assetId,
                name: asset.name,
                color: '#22c55e',
                startBar: 0,
                lengthBars: Math.max(0.5, asset.durationSec / barSec),
              });
              setActiveView('playlist');
              setTransportMode('song');
              showToast(`Placed "${asset.name}" on Playlist`, 'ok');
            }}
          />
        )}

        {/* Primary Dockable Workspace + Bottom Synth Rack */}
        <main className="flex-1 flex flex-col overflow-hidden min-w-0">
          {activeView === 'rack' && (
            <ChannelRack
              channels={project.channels}
              patterns={project.patterns}
              activePattern={activePattern}
              mixerTracks={project.mixerTracks}
              selectedChannelId={selectedChannelId}
              currentStep={displayStep}
              isPlaying={isPlaying}
              onSelectPattern={(id) => {
                setActivePatternId(id);
                setTransportMode('pattern');
              }}
              onNewPattern={newPattern}
              onClonePattern={clonePattern}
              onRenamePattern={(id, name) =>
                setProject((p) => ({
                  ...p,
                  patterns: p.patterns.map((pat) => (pat.id === id ? { ...pat, name } : pat)),
                  playlistClips: p.playlistClips.map((c) =>
                    c.patternId === id ? { ...c, name } : c
                  ),
                }))
              }
              onClearPattern={clearPattern}
              onSetPatternLength={setPatternLength}
              onSelectChannel={setSelectedChannelId}
              onUpdateChannel={updateChannel}
              onDeleteChannel={deleteChannel}
              onOpenSynth={(id) => {
                setSelectedChannelId(id);
                setSynthOpen(true);
              }}
              onOpenPianoRoll={(id) => {
                setSelectedChannelId(id);
                setActiveView('piano');
              }}
              onToggleStep={toggleStep}
              onSetStepVelocity={setStepVelocity}
              onFillEvery={fillEvery}
              onAddChannelPrompt={() => setAddChannelOpen(true)}
              onAuditionChannel={(id) => {
                const ch = project.channels.find((c) => c.id === id);
                if (ch) audioEngine.triggerNote(ch, 60, 0.86, 0.35);
              }}
            />
          )}

          {activeView === 'piano' && (
            <PianoRoll
              channels={project.channels}
              activePattern={activePattern}
              selectedChannelId={selectedChannelId}
              currentStep={displayStep}
              isPlaying={isPlaying}
              activeMidiPitches={activeMidiPitches}
              onSelectChannel={setSelectedChannelId}
              onUpdateNotes={updatePatternNotes}
              onAuditionNoteStart={(key, chId, pitch, vel = 0.85) => {
                const ch = project.channels.find((c) => c.id === chId);
                if (ch) audioEngine.noteOn(key, ch, pitch, vel);
              }}
              onAuditionNoteEnd={(key) => audioEngine.noteOff(key)}
              onConvertStepsToNotes={convertStepsToNotes}
              onSeekStep={(s) => {
                currentStepRef.current = s;
                setDisplayStep(s);
                if (isPlayingRef.current) startPlayback(s);
              }}
            />
          )}

          {activeView === 'playlist' && (
            <Playlist
              tracks={project.playlistTracks}
              clips={project.playlistClips}
              patterns={project.patterns}
              audioClips={project.audioClips}
              mixerTracks={project.mixerTracks}
              activePatternId={activePatternId}
              totalBars={project.totalBars}
              loopRangeBars={project.loopRangeBars}
              currentBar={displayBar}
              isPlaying={isPlaying}
              isRecording={isRecording}
              recordingTrackId={recordingTrackId}
              recordingStartBar={recordingStartBar}
              micLevel={micLevel}
              onSelectPattern={setActivePatternId}
              onOpenPatternEditor={(id) => {
                setActivePatternId(id);
                setTransportMode('pattern');
                setActiveView('rack');
              }}
              onAddTrack={addPlaylistTrack}
              onUpdateTrack={updatePlaylistTrack}
              onDeleteTrack={deletePlaylistTrack}
              onAddClip={addPlaylistClip}
              onUpdateClip={updatePlaylistClip}
              onDeleteClip={deletePlaylistClip}
              onSeekBar={(bar) => {
                const step = Math.floor(bar * 16);
                currentStepRef.current = step;
                setDisplayBar(bar);
                setTransportMode('song');
                if (isPlayingRef.current) startPlayback(step);
              }}
              onImportAudio={() => fileInputRef.current?.click()}
              onSetLoopEnd={(bars) =>
                setProject((p) => ({
                  ...p,
                  loopRangeBars: [0, bars],
                  totalBars: Math.max(p.totalBars, bars),
                }))
              }
            />
          )}

          {activeView === 'mixer' && (
            <Mixer
              tracks={project.mixerTracks}
              selectedTrackId={selectedMixerTrackId}
              onSelectTrack={setSelectedMixerTrackId}
              onUpdateTrack={updateMixerTrack}
              onAddEffect={addEffect}
              onUpdateEffect={updateEffect}
              onRemoveEffect={removeEffect}
              onMoveEffect={moveEffect}
            />
          )}

          {/* Bottom Docked Virtual Instrument Synth Editor */}
          {synthOpen && selectedChannel && (
            <SynthEditor
              channel={selectedChannel}
              onUpdateSynth={updateChannelSynth}
              onClose={() => setSynthOpen(false)}
              onNoteOn={(key, chId, pitch, vel = 0.85) => {
                const ch = project.channels.find((c) => c.id === chId);
                if (ch) audioEngine.noteOn(key, ch, pitch, vel);
              }}
              onNoteOff={(key) => audioEngine.noteOff(key)}
            />
          )}
        </main>
      </div>

      {/* Add Channel Instrument Picker Modal */}
      {addChannelOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setAddChannelOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[#1b1f27] border border-[#323a48] rounded-lg shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#282f3c] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#f1f5f9]">Add Virtual Instrument Channel</h2>
              <button
                onClick={() => setAddChannelOpen(false)}
                className="p-1 text-[#8490a2] hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto">
              {INSTRUMENT_CATALOG.map((inst) => (
                <button
                  key={inst.kind}
                  onClick={() => {
                    addChannel(inst.kind, inst.name, inst.color);
                    setAddChannelOpen(false);
                  }}
                  className="text-left p-2.5 rounded-md bg-[#232833] hover:bg-[#2c3342] border border-[#2f3645] hover:border-[#f07b2f]/60 transition-colors flex items-start gap-2.5"
                >
                  <span className="w-2 h-8 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: inst.color }} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#f1f5f9]">{inst.name}</div>
                    <div className="text-[10px] text-[#8490a2] leading-snug mt-0.5">{inst.description}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Windows PC Desktop App Install Guide Modal */}
      {installModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setInstallModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#1b1f27] border border-[#323a48] rounded-lg shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#282f3c] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MonitorDown className="w-4 h-4 text-[#38bdf8]" />
                <h2 className="text-sm font-semibold text-[#f1f5f9]">Install PulseLab on Windows PC</h2>
              </div>
              <button
                onClick={() => setInstallModalOpen(false)}
                className="p-1 text-[#8490a2] hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4 text-xs text-[#cbd3df] leading-relaxed">
              <div>
                <h3 className="font-semibold text-[#f1f5f9] mb-1">1. Instant Standalone App (Edge / Chrome)</h3>
                <p className="text-[#98a2b3]">
                  Open PulseLab in Microsoft Edge or Google Chrome on Windows, click the install icon in the address bar (or menu → Apps → Install PulseLab DAW). It runs in its own window with a Start Menu and desktop shortcut and works offline.
                </p>
              </div>
              <div className="border-t border-[#282f3c] pt-3">
                <h3 className="font-semibold text-[#f1f5f9] mb-1">2. Build Native Windows Installer (.exe)</h3>
                <p className="text-[#98a2b3] mb-2">
                  Download the project folder and double-click <span className="font-mono text-[#e6ebf2]">build-windows.bat</span>, or run in PowerShell:
                </p>
                <pre className="bg-[#0e1014] border border-[#262b35] rounded p-2.5 font-mono text-[11px] text-[#f07b2f] overflow-x-auto select-all">
{`npm install
npm install -D electron electron-builder
npm run build:win`}
                </pre>
                <p className="text-[11px] text-[#7c8798] mt-1.5">
                  Outputs both an NSIS setup installer and a portable .exe inside <span className="font-mono text-[#cbd3df]">release/</span>. You can also sync to GitHub to run the included <span className="font-mono text-[#cbd3df]">Build Windows EXE</span> workflow automatically in the cloud.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Offline Status Indicator */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md border border-[#eab308]/50 bg-[#252013] px-3 py-1.5 text-xs font-medium text-[#fef08a] shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode — Running locally with cached assets
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-md border text-xs font-medium shadow-xl transition-all ${
            toast.kind === 'ok'
              ? 'bg-[#17241c] border-[#22c55e]/60 text-[#dcfce7]'
              : toast.kind === 'err'
                ? 'bg-[#2a171b] border-[#f43f5e]/60 text-[#ffe4e6]'
                : 'bg-[#1e232c] border-[#3d4657] text-[#e6ebf2]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
