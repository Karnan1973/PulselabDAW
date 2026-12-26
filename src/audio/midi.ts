export interface MidiCallbacks {
  onNoteOn: (pitch: number, velocity: number) => void;
  onNoteOff: (pitch: number) => void;
  onDeviceChange?: (names: string[]) => void;
}

export async function connectWebMidi(callbacks: MidiCallbacks): Promise<() => void> {
  const nav = navigator as Navigator & {
    requestMIDIAccess?: () => Promise<MIDIAccess>;
  };
  if (typeof nav.requestMIDIAccess !== 'function') {
    return () => {};
  }

  let access: MIDIAccess;
  try {
    access = await nav.requestMIDIAccess({ sysex: false });
  } catch {
    return () => {};
  }

  const boundInputs: MIDIInput[] = [];

  const handleMessage = (event: MIDIMessageEvent) => {
    const data = event.data;
    if (!data || data.length < 3) return;
    const status = data[0] & 0xf0;
    const note = data[1];
    const vel = data[2];

    if (status === 0x90 && vel > 0) {
      callbacks.onNoteOn(note, Math.max(0.08, Math.min(1, vel / 127)));
    } else if (status === 0x80 || (status === 0x90 && vel === 0)) {
      callbacks.onNoteOff(note);
    }
  };

  const syncInputs = () => {
    boundInputs.forEach((inp) => {
      inp.onmidimessage = null;
    });
    boundInputs.length = 0;
    const names: string[] = [];
    access.inputs.forEach((input) => {
      input.onmidimessage = handleMessage;
      boundInputs.push(input);
      if (input.name) names.push(input.name);
    });
    callbacks.onDeviceChange?.(names);
  };

  syncInputs();
  access.onstatechange = syncInputs;

  return () => {
    access.onstatechange = null;
    boundInputs.forEach((inp) => {
      inp.onmidimessage = null;
    });
  };
}
