let audioContext;

function getAudioContext() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  audioContext ??= new AudioContextConstructor();
  return audioContext;
}

export async function playRadioCue(cue, onLedChange = () => {}) {
  const context = getAudioContext();
  if (!context) return false;

  const sequences = {
    start: [{ frequency: 880, at: 0, length: 0.16, led: "red" }],
    stop: [
      { frequency: 1174, at: 0, length: 0.11, led: "green" },
      { frequency: 740, at: 0.2, length: 0.13, led: "green" },
    ],
    incoming: [
      { frequency: 660, at: 0, length: 0.08 },
      { frequency: 880, at: 0.12, length: 0.12 },
    ],
    alert: [
      { frequency: 740, at: 0, length: 0.1 },
      { frequency: 880, at: 0.16, length: 0.1 },
      { frequency: 740, at: 0.32, length: 0.1 },
    ],
  };
  const notes = sequences[cue];
  if (!notes) return false;

  try {
    if (context.state === "suspended") await context.resume();

    const now = context.currentTime;
    for (const note of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = now + note.at;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(note.frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.1, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.length);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.length + 0.01);

      if (note.led) {
        window.setTimeout(() => onLedChange(note.led), note.at * 1000);
        window.setTimeout(() => onLedChange("off"), (note.at + note.length) * 1000);
      }
    }

    return true;
  } catch (error) {
    onLedChange("off");
    console.warn("Não foi possível reproduzir o som do rádio.", error);
    return false;
  }
}
