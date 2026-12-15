/**
 * A short two-note chime made with the Web Audio API: no audio file to
 * download or license, and it plays at a gentle volume.
 *
 * Browsers only allow sound after the person has interacted with the page,
 * so the audio context is unlocked on the first click or key press.
 */
type AudioContextCtor = typeof AudioContext;

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext) as AudioContextCtor | undefined;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

/** Call once at start-up: prepares the audio context on the first user gesture. */
export function unlockSoundOnFirstGesture() {
  const unlock = () => {
    void context()?.resume();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function playChime(volume = 0.18) {
  const audio = context();
  if (!audio || audio.state !== 'running') return;
  const start = audio.currentTime + 0.01;
  // E5 then A5, each a soft sine with a quick attack and a gentle decay.
  [659.25, 880].forEach((freq, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const t = start + i * 0.14;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.5);
  });
}
