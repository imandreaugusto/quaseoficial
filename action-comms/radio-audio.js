let audioContext;

function getAudioContext() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  audioContext ??= new AudioContextConstructor();
  return audioContext;
}

export async function unlockRadioAudio() {
  try {
    const context = getAudioContext();
    if (!context) return false;
    if (context.state !== "running") await context.resume();
    return context.state === "running";
  } catch (error) {
    console.warn("Não foi possível desbloquear o áudio do rádio.", error);
    return false;
  }
}

export async function playRadioCue(cue) {
  const nextelSequence = Array.from({ length: 4 }, (_, index) => ({
    frequency: 1850,
    at: index * 0.06,
    length: 0.035,
  }));
  const sequences = {
    start: nextelSequence,
    incoming: nextelSequence,
    stop: [{ frequency: 1200, at: 0, length: 0.08 }],
    alert: [
      { frequency: 740, at: 0, length: 0.1 },
      { frequency: 880, at: 0.16, length: 0.1 },
      { frequency: 740, at: 0.32, length: 0.1 },
    ],
  };
  const notes = sequences[cue];
  if (!notes) return false;
  const duration = Math.max(...notes.map((note) => note.at + note.length));

  try {
    if (!await unlockRadioAudio()) return false;
    const context = getAudioContext();
    if (!context) return false;

    const now = context.currentTime;
    for (const note of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = now + note.at;
      oscillator.type = cue === "alert" ? "sine" : "triangle";
      oscillator.frequency.setValueAtTime(note.frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.length);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + note.length);
    }

    if (cue === "incoming") {
      await new Promise((resolve) => window.setTimeout(resolve, duration * 1000));
    }
    return true;
  } catch (error) {
    console.warn("Não foi possível reproduzir o som do rádio.", error);
    return false;
  }
}
