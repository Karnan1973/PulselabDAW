import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pencil,
  MousePointer2,
  Eraser,
  ZoomIn,
  ZoomOut,
  Trash2,
  Wand2,
  Eye,
  Sparkles,
} from 'lucide-react';
import type { Channel, MidiNote, Pattern } from '../types/daw';
import {
  CHORD_STAMPS,
  isBlackKey,
  isNoteInScale,
  midiToNoteName,
  SCALES,
} from '../audio/presets';

interface PianoRollProps {
  channels: Channel[];
  activePattern: Pattern;
  selectedChannelId: string;
  currentStep: number;
  isPlaying: boolean;
  activeMidiPitches: Set<number>;
  onSelectChannel: (id: string) => void;
  onUpdateNotes: (patternId: string, notes: MidiNote[]) => void;
  onAuditionNoteStart: (key: string, channelId: string, pitch: number, velocity?: number) => void;
  onAuditionNoteEnd: (key: string) => void;
  onConvertStepsToNotes: (channelId: string) => void;
  onSeekStep: (step: number) => void;
}

const MIN_MIDI = 36; // C2
const MAX_MIDI = 84; // C6
const NUM_ROWS = MAX_MIDI - MIN_MIDI + 1;
const KEY_WIDTH = 72;
const RULER_HEIGHT = 26;

type ToolMode = 'draw' | 'select' | 'erase';

export const PianoRoll: React.FC<PianoRollProps> = ({
  channels,
  activePattern,
  selectedChannelId,
  currentStep,
  isPlaying,
  activeMidiPitches,
  onSelectChannel,
  onUpdateNotes,
  onAuditionNoteStart,
  onAuditionNoteEnd,
  onConvertStepsToNotes,
  onSeekStep,
}) => {
  const channel = channels.find((c) => c.id === selectedChannelId) ?? channels[0];
  const [tool, setTool] = useState<ToolMode>('draw');
  const [snapSteps, setSnapSteps] = useState<number>(0.5); // 1/32 or 1/16=1, 1/8=2
  const [scaleKey, setScaleKey] = useState<string>('c_minor');
  const [chordKey, setChordKey] = useState<string>('single');
  const [showGhost, setShowGhost] = useState(true);
  const [stepWidth, setStepWidth] = useState(34);
  const [rowHeight, setRowHeight] = useState(18);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hoveredPitch, setHoveredPitch] = useState<number | null>(null);
  const [lastDuration, setLastDuration] = useState<number>(2);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const velCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeKeyRef = useRef<number | null>(null);

  const dragRef = useRef<{
    kind: 'none' | 'move' | 'resize' | 'marquee' | 'erase' | 'draw';
    startX: number;
    startY: number;
    startStep: number;
    startPitch: number;
    noteId?: string;
    initialNotes: MidiNote[];
    moved: boolean;
  }>({
    kind: 'none',
    startX: 0,
    startY: 0,
    startStep: 0,
    startPitch: 60,
    initialNotes: [],
    moved: false,
  });

  const totalSteps = Math.max(activePattern.lengthSteps, 32);
  const gridWidth = totalSteps * stepWidth;
  const gridHeight = NUM_ROWS * rowHeight;

  const channelNotes = activePattern.notes.filter((n) => n.channelId === channel?.id);
  const ghostNotes = activePattern.notes.filter((n) => n.channelId !== channel?.id);

  // Center vertical scroll around C4 (MIDI 60) on mount
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      const targetRow = MAX_MIDI - 64;
      el.scrollTop = Math.max(0, targetRow * rowHeight - el.clientHeight * 0.35);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snapValue = useCallback(
    (s: number) => {
      if (snapSteps <= 0) return Math.max(0, s);
      return Math.max(0, Math.round(s / snapSteps) * snapSteps);
    },
    [snapSteps]
  );

  // Keyboard Delete for selected notes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.size > 0) {
        e.preventDefault();
        onUpdateNotes(
          activePattern.id,
          activePattern.notes.filter((n) => !selectedIds.has(n.id))
        );
        setSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePattern.id, activePattern.notes, onUpdateNotes, selectedIds]);

  // Draw top ruler canvas
  useEffect(() => {
    const canvas = rulerCanvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = gridWidth * dpr;
    canvas.height = RULER_HEIGHT * dpr;
    canvas.style.width = `${gridWidth}px`;
    canvas.style.height = `${RULER_HEIGHT}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#181b21';
    ctx.fillRect(0, 0, gridWidth, RULER_HEIGHT);
    ctx.strokeStyle = '#272c36';
    ctx.beginPath();
    ctx.moveTo(0, RULER_HEIGHT - 0.5);
    ctx.lineTo(gridWidth, RULER_HEIGHT - 0.5);
    ctx.stroke();

    // Ticks and Bar numbers
    for (let s = 0; s <= totalSteps; s++) {
      const x = s * stepWidth;
      const isBar = s % 16 === 0;
      const isBeat = s % 4 === 0;
      if (isBar) {
        ctx.strokeStyle = '#4a5366';
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, RULER_HEIGHT);
        ctx.stroke();
        ctx.fillStyle = '#d8e0ec';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(`${Math.floor(s / 16) + 1}`, x + 5, 16);
      } else if (isBeat) {
        ctx.strokeStyle = '#2f3644';
        ctx.beginPath();
        ctx.moveTo(x + 0.5, RULER_HEIGHT - 10);
        ctx.lineTo(x + 0.5, RULER_HEIGHT);
        ctx.stroke();
        ctx.fillStyle = '#707b8f';
        ctx.font = '400 9px "JetBrains Mono", monospace';
        ctx.fillText(`${Math.floor(s / 16) + 1}.${Math.floor((s % 16) / 4) + 1}`, x + 3, 15);
      } else {
        ctx.strokeStyle = '#232833';
        ctx.beginPath();
        ctx.moveTo(x + 0.5, RULER_HEIGHT - 5);
        ctx.lineTo(x + 0.5, RULER_HEIGHT);
        ctx.stroke();
      }
    }

    // Pattern loop end marker
    if (activePattern.lengthSteps < totalSteps) {
      const ex = activePattern.lengthSteps * stepWidth;
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(ex, 0, gridWidth - ex, RULER_HEIGHT);
      ctx.strokeStyle = '#f07b2f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ex, 0);
      ctx.lineTo(ex, RULER_HEIGHT);
      ctx.stroke();
    }

    // Playhead triangle
    const phX = (currentStep % activePattern.lengthSteps) * stepWidth;
    ctx.fillStyle = '#f07b2f';
    ctx.beginPath();
    ctx.moveTo(phX - 5, 0);
    ctx.lineTo(phX + 5, 0);
    ctx.lineTo(phX, 9);
    ctx.closePath();
    ctx.fill();
  }, [activePattern.lengthSteps, currentStep, gridWidth, stepWidth, totalSteps]);

  // Draw main Piano Roll grid + notes canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = gridWidth * dpr;
    canvas.height = gridHeight * dpr;
    canvas.style.width = `${gridWidth}px`;
    canvas.style.height = `${gridHeight}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Horizontal rows (scale highlighting + black key shading)
    for (let i = 0; i < NUM_ROWS; i++) {
      const midi = MAX_MIDI - i;
      const y = i * rowHeight;
      const black = isBlackKey(midi);
      const inScale = isNoteInScale(midi, scaleKey);
      const isRoot = scaleKey !== 'none' && (((midi - SCALES[scaleKey].root) % 12) + 12) % 12 === 0;

      if (hoveredPitch === midi || activeMidiPitches.has(midi)) {
        ctx.fillStyle = 'rgba(240, 123, 47, 0.14)';
      } else if (isRoot) {
        ctx.fillStyle = '#1f2630';
      } else if (!inScale) {
        ctx.fillStyle = '#12151a';
      } else if (black) {
        ctx.fillStyle = '#171b22';
      } else {
        ctx.fillStyle = '#1c2129';
      }
      ctx.fillRect(0, y, gridWidth, rowHeight);

      // Subtle row divider
      ctx.strokeStyle = midi % 12 === 0 ? '#2e3645' : '#212630';
      ctx.lineWidth = midi % 12 === 0 ? 1.2 : 0.7;
      ctx.beginPath();
      ctx.moveTo(0, y + rowHeight - 0.5);
      ctx.lineTo(gridWidth, y + rowHeight - 0.5);
      ctx.stroke();
    }

    // Vertical gridlines (steps / beats / bars)
    for (let s = 0; s <= totalSteps; s++) {
      const x = s * stepWidth + 0.5;
      const isBar = s % 16 === 0;
      const isBeat = s % 4 === 0;
      ctx.strokeStyle = isBar ? '#414b5e' : isBeat ? '#2e3544' : '#212630';
      ctx.lineWidth = isBar ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, gridHeight);
      ctx.stroke();
    }

    // Dim area beyond pattern length
    if (activePattern.lengthSteps < totalSteps) {
      ctx.fillStyle = 'rgba(10, 12, 16, 0.45)';
      ctx.fillRect(activePattern.lengthSteps * stepWidth, 0, gridWidth - activePattern.lengthSteps * stepWidth, gridHeight);
    }

    // Ghost notes from other channels
    if (showGhost) {
      for (const g of ghostNotes) {
        if (g.pitch < MIN_MIDI || g.pitch > MAX_MIDI) continue;
        const y = (MAX_MIDI - g.pitch) * rowHeight + 2;
        const x = g.startStep * stepWidth + 1;
        const w = Math.max(4, g.durationSteps * stepWidth - 2);
        const h = Math.max(4, rowHeight - 4);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
    }

    // Active channel MIDI notes
    const noteColor = channel?.color ?? '#f07b2f';
    for (const note of channelNotes) {
      if (note.pitch < MIN_MIDI || note.pitch > MAX_MIDI) continue;
      const isSelected = selectedIds.has(note.id);
      const y = (MAX_MIDI - note.pitch) * rowHeight + 1.5;
      const x = note.startStep * stepWidth + 0.5;
      const w = Math.max(6, note.durationSteps * stepWidth - 1.5);
      const h = Math.max(5, rowHeight - 3);

      // Note fill with velocity alpha
      ctx.globalAlpha = isSelected ? 1 : 0.58 + note.velocity * 0.42;
      ctx.fillStyle = isSelected ? '#ff9d57' : noteColor;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 2.5);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Top glossy highlight bevel (like FL Studio notes)
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 1, y + 1, Math.max(2, w - 2), 2);

      // Crisp outline
      ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(0,0,0,0.55)';
      ctx.lineWidth = isSelected ? 1.5 : 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 2.5);
      ctx.stroke();

      // Right resize grip tick
      if (w > 18) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x + w - 4, y + 3, 2, Math.max(2, h - 6));
      }

      // Note name label inside note
      if (w >= 26 && rowHeight >= 14) {
        ctx.fillStyle = '#0d1014';
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        ctx.fillText(midiToNoteName(note.pitch), x + 4, y + h - 4);
      }
    }

    // Marquee selection box
    if (marquee) {
      const mx = Math.min(marquee.x1, marquee.x2);
      const my = Math.min(marquee.y1, marquee.y2);
      const mw = Math.abs(marquee.x2 - marquee.x1);
      const mh = Math.abs(marquee.y2 - marquee.y1);
      ctx.fillStyle = 'rgba(240, 123, 47, 0.16)';
      ctx.strokeStyle = '#f07b2f';
      ctx.lineWidth = 1;
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeRect(mx + 0.5, my + 0.5, mw, mh);
    }

    // Vertical playhead line
    const phX = (currentStep % activePattern.lengthSteps) * stepWidth;
    ctx.strokeStyle = isPlaying ? '#f07b2f' : 'rgba(240, 123, 47, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(phX + 0.5, 0);
    ctx.lineTo(phX + 0.5, gridHeight);
    ctx.stroke();
  }, [
    activeMidiPitches,
    activePattern.lengthSteps,
    channel?.color,
    channelNotes,
    currentStep,
    ghostNotes,
    gridHeight,
    gridWidth,
    hoveredPitch,
    isPlaying,
    marquee,
    rowHeight,
    scaleKey,
    selectedIds,
    showGhost,
    stepWidth,
    totalSteps,
  ]);

  // Draw bottom velocity lane
  useEffect(() => {
    const canvas = velCanvasRef.current;
    if (!canvas) return;
    const h = 74;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = gridWidth * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${gridWidth}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#111419';
    ctx.fillRect(0, 0, gridWidth, h);

    // Subtle horizontal guide lines
    [0.25, 0.5, 0.75].forEach((lvl) => {
      const gy = h - lvl * (h - 10) - 4;
      ctx.strokeStyle = '#1d222b';
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(gridWidth, gy);
      ctx.stroke();
    });

    // Bar markers
    for (let s = 0; s <= totalSteps; s += 4) {
      const x = s * stepWidth + 0.5;
      ctx.strokeStyle = s % 16 === 0 ? '#2f3745' : '#1b2028';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const noteColor = channel?.color ?? '#f07b2f';
    for (const note of channelNotes) {
      const x = note.startStep * stepWidth + 4;
      const barH = Math.max(4, note.velocity * (h - 12));
      const y = h - barH - 2;
      const isSelected = selectedIds.has(note.id);
      ctx.strokeStyle = isSelected ? '#ffffff' : noteColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, h - 2);
      ctx.lineTo(x, y + 3);
      ctx.stroke();
      ctx.fillStyle = isSelected ? '#ffffff' : noteColor;
      ctx.beginPath();
      ctx.arc(x, y + 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [channel?.color, channelNotes, gridWidth, selectedIds, stepWidth, totalSteps]);

  const coordsToStepPitch = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const step = Math.max(0, x / stepWidth);
    const pitch = MAX_MIDI - Math.floor(y / rowHeight);
    return { x, y, step, pitch: Math.max(MIN_MIDI, Math.min(MAX_MIDI, pitch)) };
  };

  const hitTestNote = (x: number, y: number): { note: MidiNote; edge: boolean } | null => {
    for (let i = channelNotes.length - 1; i >= 0; i--) {
      const note = channelNotes[i];
      const nx = note.startStep * stepWidth;
      const nw = Math.max(8, note.durationSteps * stepWidth);
      const ny = (MAX_MIDI - note.pitch) * rowHeight;
      if (x >= nx && x <= nx + nw && y >= ny && y <= ny + rowHeight) {
        return { note, edge: x >= nx + nw - 7 };
      }
    }
    return null;
  };

  const handleGridPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!channel) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y, step, pitch } = coordsToStepPitch(e);
    const hit = hitTestNote(x, y);

    // Right click always erases
    if (e.button === 2 || tool === 'erase') {
      if (hit) {
        onUpdateNotes(
          activePattern.id,
          activePattern.notes.filter((n) => n.id !== hit.note.id)
        );
      }
      dragRef.current = {
        kind: 'erase',
        startX: x,
        startY: y,
        startStep: step,
        startPitch: pitch,
        initialNotes: activePattern.notes,
        moved: false,
      };
      return;
    }

    if (hit) {
      if (hit.edge) {
        setSelectedIds(new Set([hit.note.id]));
        dragRef.current = {
          kind: 'resize',
          startX: x,
          startY: y,
          startStep: step,
          startPitch: pitch,
          noteId: hit.note.id,
          initialNotes: activePattern.notes,
          moved: false,
        };
      } else {
        const nextSel = selectedIds.has(hit.note.id)
          ? selectedIds
          : e.shiftKey
            ? new Set([...selectedIds, hit.note.id])
            : new Set([hit.note.id]);
        setSelectedIds(nextSel);
        onAuditionNoteStart('pr-preview', channel.id, hit.note.pitch, hit.note.velocity);
        dragRef.current = {
          kind: 'move',
          startX: x,
          startY: y,
          startStep: step,
          startPitch: pitch,
          noteId: hit.note.id,
          initialNotes: activePattern.notes,
          moved: false,
        };
      }
      return;
    }

    // Empty grid click
    if (tool === 'select') {
      if (!e.shiftKey) setSelectedIds(new Set());
      setMarquee({ x1: x, y1: y, x2: x, y2: y });
      dragRef.current = {
        kind: 'marquee',
        startX: x,
        startY: y,
        startStep: step,
        startPitch: pitch,
        initialNotes: activePattern.notes,
        moved: false,
      };
      return;
    }

    // Draw note (or chord stamp)
    const startStep = Math.floor(step / Math.max(0.25, snapSteps || 0.25)) * Math.max(0.25, snapSteps || 0.25);
    const intervals = CHORD_STAMPS[chordKey]?.intervals ?? [0];
    const newNotes: MidiNote[] = intervals
      .map((iv) => pitch + iv)
      .filter((p) => p >= MIN_MIDI && p <= MAX_MIDI)
      .map((p) => ({
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${p}`,
        channelId: channel.id,
        pitch: p,
        startStep: Math.max(0, startStep),
        durationSteps: Math.max(0.25, lastDuration),
        velocity: 0.82,
      }));

    if (newNotes.length > 0) {
      newNotes.forEach((nn, i) => onAuditionNoteStart(`pr-draw-${i}`, channel.id, nn.pitch, nn.velocity));
      const updated = [...activePattern.notes, ...newNotes];
      onUpdateNotes(activePattern.id, updated);
      setSelectedIds(new Set(newNotes.map((nn) => nn.id)));
      dragRef.current = {
        kind: 'draw',
        startX: x,
        startY: y,
        startStep,
        startPitch: pitch,
        noteId: newNotes[0].id,
        initialNotes: updated,
        moved: false,
      };
    }
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, step, pitch } = coordsToStepPitch(e);
    setHoveredPitch(pitch);
    const d = dragRef.current;

    if (d.kind === 'none') {
      const hit = hitTestNote(x, y);
      e.currentTarget.style.cursor =
        tool === 'erase' ? 'crosshair' : hit ? (hit.edge ? 'ew-resize' : 'grab') : tool === 'select' ? 'crosshair' : 'cell';
      return;
    }

    if (d.kind === 'erase') {
      const hit = hitTestNote(x, y);
      if (hit) {
        onUpdateNotes(
          activePattern.id,
          activePattern.notes.filter((n) => n.id !== hit.note.id)
        );
      }
      return;
    }

    if (d.kind === 'marquee') {
      setMarquee({ x1: d.startX, y1: d.startY, x2: x, y2: y });
      const minX = Math.min(d.startX, x) / stepWidth;
      const maxX = Math.max(d.startX, x) / stepWidth;
      const pTop = MAX_MIDI - Math.floor(Math.min(d.startY, y) / rowHeight);
      const pBot = MAX_MIDI - Math.floor(Math.max(d.startY, y) / rowHeight);
      const sel = new Set<string>();
      for (const n of channelNotes) {
        if (n.startStep + n.durationSteps >= minX && n.startStep <= maxX && n.pitch <= pTop && n.pitch >= pBot) {
          sel.add(n.id);
        }
      }
      setSelectedIds(sel);
      return;
    }

    if (d.kind === 'resize' && d.noteId) {
      const baseNote = d.initialNotes.find((n) => n.id === d.noteId);
      if (!baseNote) return;
      const rawDur = step - baseNote.startStep;
      const dur = Math.max(snapSteps > 0 ? snapSteps : 0.25, snapValue(rawDur));
      setLastDuration(dur);
      onUpdateNotes(
        activePattern.id,
        d.initialNotes.map((n) => (n.id === d.noteId ? { ...n, durationSteps: dur } : n))
      );
      return;
    }

    if (d.kind === 'draw' && d.noteId && chordKey === 'single') {
      const baseNote = d.initialNotes.find((n) => n.id === d.noteId);
      if (!baseNote) return;
      if (step > baseNote.startStep + 0.5) {
        const dur = Math.max(snapSteps > 0 ? snapSteps : 0.25, snapValue(step - baseNote.startStep));
        setLastDuration(dur);
        onUpdateNotes(
          activePattern.id,
          d.initialNotes.map((n) => (n.id === d.noteId ? { ...n, durationSteps: dur } : n))
        );
      }
      return;
    }

    if (d.kind === 'move' && d.noteId) {
      const dStep = snapValue(step) - snapValue(d.startStep);
      const dPitch = pitch - d.startPitch;
      if (dStep === 0 && dPitch === 0 && !d.moved) return;
      d.moved = true;
      const moveIds = selectedIds.size > 0 && selectedIds.has(d.noteId) ? selectedIds : new Set([d.noteId]);
      onUpdateNotes(
        activePattern.id,
        d.initialNotes.map((n) => {
          if (!moveIds.has(n.id)) return n;
          return {
            ...n,
            startStep: Math.max(0, Math.min(totalSteps - 0.25, n.startStep + dStep)),
            pitch: Math.max(MIN_MIDI, Math.min(MAX_MIDI, n.pitch + dPitch)),
          };
        })
      );
    }
  };

  const handleGridPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current.kind = 'none';
    setMarquee(null);
    onAuditionNoteEnd('pr-preview');
    for (let i = 0; i < 6; i++) onAuditionNoteEnd(`pr-draw-${i}`);
  };

  const handleVelocityPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.buttons !== 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const vel = Math.max(0.08, Math.min(1, 1 - y / rect.height));
    const step = x / stepWidth;
    // Update closest note stalk within 0.6 steps
    let closest: MidiNote | null = null;
    let bestDist = 0.7;
    for (const n of channelNotes) {
      const dist = Math.abs(n.startStep - step);
      if (dist < bestDist) {
        bestDist = dist;
        closest = n;
      }
    }
    if (closest) {
      onUpdateNotes(
        activePattern.id,
        activePattern.notes.map((n) => (n.id === closest!.id ? { ...n, velocity: vel } : n))
      );
    }
  };

  const handleQuantize = () => {
    const q = Math.max(0.25, snapSteps || 0.5);
    onUpdateNotes(
      activePattern.id,
      activePattern.notes.map((n) =>
        n.channelId === channel?.id
          ? {
              ...n,
              startStep: Math.round(n.startStep / q) * q,
              durationSteps: Math.max(q, Math.round(n.durationSteps / q) * q),
            }
          : n
      )
    );
  };

  const handleHumanize = () => {
    onUpdateNotes(
      activePattern.id,
      activePattern.notes.map((n) =>
        n.channelId === channel?.id
          ? {
              ...n,
              velocity: Math.max(0.2, Math.min(1, n.velocity + (Math.random() - 0.5) * 0.22)),
            }
          : n
      )
    );
  };

  const handleClearChannelNotes = () => {
    onUpdateNotes(
      activePattern.id,
      activePattern.notes.filter((n) => n.channelId !== channel?.id)
    );
    setSelectedIds(new Set());
  };

  return (
    <div className="flex-1 flex flex-col bg-[#14171b] overflow-hidden">
      {/* Piano Roll Toolbar */}
      <div className="h-11 shrink-0 px-3 bg-[#1a1d23] border-b border-[#262b35] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          {/* Channel Selector */}
          <div className="flex items-center gap-1.5 bg-[#121418] border border-[#2a303c] rounded px-2 h-7">
            <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: channel?.color ?? '#f07b2f' }} />
            <select
              value={channel?.id ?? ''}
              onChange={(e) => {
                onSelectChannel(e.target.value);
                setSelectedIds(new Set());
              }}
              className="bg-transparent text-xs font-medium text-[#e6ebf2] focus:outline-none cursor-pointer"
            >
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id} className="bg-[#1a1d23] text-[#e6ebf2]">
                  {ch.name}
                </option>
              ))}
            </select>
          </div>

          <span className="text-[11px] text-[#6e7889] hidden sm:inline whitespace-nowrap">
            {activePattern.name}
          </span>

          {/* Tool Selector */}
          <div className="flex items-center bg-[#121418] border border-[#2a303c] rounded p-0.5">
            {([
              { id: 'draw', icon: <Pencil className="w-3.5 h-3.5" />, label: 'Draw Notes' },
              { id: 'select', icon: <MousePointer2 className="w-3.5 h-3.5" />, label: 'Select / Marquee' },
              { id: 'erase', icon: <Eraser className="w-3.5 h-3.5" />, label: 'Erase Notes' },
            ] as const).map((t) => (
              <button
                key={t.id}
                onClick={() => setTool(t.id)}
                title={t.label}
                className={`w-7 h-6 rounded flex items-center justify-center transition-colors ${
                  tool === t.id ? 'bg-[#f07b2f] text-[#111316]' : 'text-[#8490a2] hover:text-white'
                }`}
              >
                {t.icon}
              </button>
            ))}
          </div>

          {/* Snap Grid */}
          <select
            value={snapSteps}
            onChange={(e) => setSnapSteps(Number(e.target.value))}
            title="Grid Snap"
            className="h-7 bg-[#121418] border border-[#2a303c] rounded px-2 text-[11px] text-[#cbd3df] focus:outline-none cursor-pointer"
          >
            <option value={4} className="bg-[#1a1d23]">Snap: 1/4</option>
            <option value={2} className="bg-[#1a1d23]">Snap: 1/8</option>
            <option value={1} className="bg-[#1a1d23]">Snap: 1/16</option>
            <option value={0.5} className="bg-[#1a1d23]">Snap: 1/32</option>
            <option value={0} className="bg-[#1a1d23]">Snap: Off</option>
          </select>

          {/* Scale Highlight */}
          <select
            value={scaleKey}
            onChange={(e) => setScaleKey(e.target.value)}
            title="Scale Highlighting"
            className="h-7 bg-[#121418] border border-[#2a303c] rounded px-2 text-[11px] text-[#cbd3df] focus:outline-none cursor-pointer hidden md:block"
          >
            {Object.entries(SCALES).map(([k, s]) => (
              <option key={k} value={k} className="bg-[#1a1d23]">
                Scale: {s.label}
              </option>
            ))}
          </select>

          {/* Chord Stamp */}
          <select
            value={chordKey}
            onChange={(e) => setChordKey(e.target.value)}
            title="Stamp Chords"
            className="h-7 bg-[#121418] border border-[#2a303c] rounded px-2 text-[11px] text-[#cbd3df] focus:outline-none cursor-pointer hidden lg:block"
          >
            {Object.entries(CHORD_STAMPS).map(([k, c]) => (
              <option key={k} value={k} className="bg-[#1a1d23]">
                Stamp: {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowGhost((g) => !g)}
            title="Toggle Ghost Notes from other channels"
            className={`h-7 px-2 rounded border text-[11px] flex items-center gap-1 whitespace-nowrap ${
              showGhost
                ? 'bg-[#2a303c] border-[#434d61] text-[#e2e8f0]'
                : 'bg-transparent border-transparent text-[#707b8f] hover:text-[#cbd3df]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> Ghost
          </button>

          <button
            onClick={handleQuantize}
            title="Quantize notes to snap grid"
            className="h-7 px-2 rounded bg-[#232832] hover:bg-[#2d3442] text-[#cbd3df] text-[11px] flex items-center gap-1 whitespace-nowrap"
          >
            <Wand2 className="w-3 h-3 text-[#f07b2f]" /> Quantize
          </button>

          <button
            onClick={handleHumanize}
            title="Humanize note velocities"
            className="h-7 px-2 rounded bg-[#232832] hover:bg-[#2d3442] text-[#cbd3df] text-[11px] hidden xl:flex items-center gap-1 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3 text-[#38bdf8]" /> Humanize
          </button>

          {channel && (activePattern.steps[channel.id]?.some((s) => s.active) ?? false) && (
            <button
              onClick={() => onConvertStepsToNotes(channel.id)}
              title="Convert Step Sequencer steps into Piano Roll notes"
              className="h-7 px-2 rounded bg-[#232832] hover:bg-[#2d3442] text-[#f07b2f] text-[11px] whitespace-nowrap"
            >
              From Steps
            </button>
          )}

          {/* Zoom */}
          <div className="flex items-center bg-[#121418] border border-[#2a303c] rounded ml-1">
            <button
              onClick={() => setStepWidth((w) => Math.max(18, w - 6))}
              className="w-6 h-7 flex items-center justify-center text-[#8490a2] hover:text-white"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setStepWidth((w) => Math.min(72, w + 6))}
              className="w-6 h-7 flex items-center justify-center text-[#8490a2] hover:text-white"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={handleClearChannelNotes}
            title="Clear notes for this channel"
            className="w-7 h-7 rounded flex items-center justify-center text-[#7e899b] hover:text-[#f43f5e] hover:bg-[#252a34]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Piano Roll Viewport */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-auto relative">
          <div className="inline-flex flex-col" style={{ minWidth: KEY_WIDTH + gridWidth }}>
            {/* Sticky Ruler Row */}
            <div className="flex sticky top-0 z-20">
              <div
                className="sticky left-0 z-30 bg-[#181b21] border-b border-r border-[#272c36] flex items-center justify-center text-[10px] font-mono text-[#7c8798] shrink-0"
                style={{ width: KEY_WIDTH, height: RULER_HEIGHT }}
              >
                {hoveredPitch ? midiToNoteName(hoveredPitch) : 'PIANO'}
              </div>
              <canvas
                ref={rulerCanvasRef}
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const s = Math.max(0, Math.min(activePattern.lengthSteps - 0.1, (e.clientX - rect.left) / stepWidth));
                  onSeekStep(s);
                }}
                className="cursor-pointer block"
              />
            </div>

            {/* Piano Keyboard + Canvas Grid Row */}
            <div className="flex">
              {/* Sticky Left Piano Keyboard */}
              <div
                className="sticky left-0 z-10 shrink-0 border-r border-[#2b313e] bg-[#14171c]"
                style={{ width: KEY_WIDTH, height: gridHeight }}
              >
                {Array.from({ length: NUM_ROWS }, (_, i) => {
                  const midi = MAX_MIDI - i;
                  const black = isBlackKey(midi);
                  const isC = midi % 12 === 0;
                  const active = activeMidiPitches.has(midi) || hoveredPitch === midi;
                  return (
                    <div
                      key={midi}
                      onPointerDown={() => {
                        if (!channel) return;
                        activeKeyRef.current = midi;
                        onAuditionNoteStart('piano-key', channel.id, midi, 0.85);
                      }}
                      onPointerEnter={(e) => {
                        setHoveredPitch(midi);
                        if (e.buttons === 1 && channel && activeKeyRef.current !== midi) {
                          activeKeyRef.current = midi;
                          onAuditionNoteStart('piano-key', channel.id, midi, 0.85);
                        }
                      }}
                      onPointerUp={() => {
                        activeKeyRef.current = null;
                        onAuditionNoteEnd('piano-key');
                      }}
                      onPointerLeave={() => {
                        if (activeKeyRef.current === midi) {
                          activeKeyRef.current = null;
                          onAuditionNoteEnd('piano-key');
                        }
                      }}
                      className={`relative flex items-center justify-end pr-1.5 border-b cursor-pointer select-none transition-colors ${
                        black
                          ? active
                            ? 'bg-[#f07b2f] text-[#111316] border-[#1c2027]'
                            : 'bg-[#191d24] text-[#6d788b] border-[#111418] hover:bg-[#252b35]'
                          : active
                            ? 'bg-[#ffb37c] text-[#111316] border-[#cbd3df]'
                            : 'bg-[#dde3ec] text-[#353d4a] border-[#b7c0ce] hover:bg-[#edf1f7]'
                      }`}
                      style={{ height: rowHeight }}
                    >
                      {black && (
                        <div className="absolute right-0 top-0 bottom-0 w-1.5 bg-[#0e1014]/35" />
                      )}
                      <span
                        className={`font-mono text-[9.5px] leading-none ${
                          isC ? 'font-bold' : 'font-normal opacity-75'
                        }`}
                      >
                        {isC || active ? midiToNoteName(midi) : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* High-DPI Interactive Note Grid */}
              <canvas
                ref={canvasRef}
                onPointerDown={handleGridPointerDown}
                onPointerMove={handleGridPointerMove}
                onPointerUp={handleGridPointerUp}
                onPointerLeave={() => setHoveredPitch(null)}
                onContextMenu={(e) => e.preventDefault()}
                onWheel={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    setStepWidth((w) => Math.max(18, Math.min(72, w + (e.deltaY < 0 ? 4 : -4))));
                  } else if (e.altKey) {
                    e.preventDefault();
                    setRowHeight((h) => Math.max(12, Math.min(28, h + (e.deltaY < 0 ? 2 : -2))));
                  }
                }}
                className="block"
              />
            </div>

            {/* Bottom Synced Velocity Lane */}
            <div className="flex sticky bottom-0 z-10 border-t border-[#272c36]">
              <div
                className="sticky left-0 z-20 bg-[#15181e] border-r border-[#272c36] flex items-center justify-center text-[10px] font-medium text-[#7e899b] shrink-0"
                style={{ width: KEY_WIDTH, height: 74 }}
              >
                Velocity
              </div>
              <canvas
                ref={velCanvasRef}
                onPointerDown={handleVelocityPointer}
                onPointerMove={handleVelocityPointer}
                className="block cursor-ns-resize"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
