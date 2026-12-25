// Original, locally synthesized accompaniment to the public-domain Silent Night melody.
// Frequencies are equal-tempered; the timer only schedules short batches ahead.
const notes = [
    [67,1.5],[69,.5],[67,1],[64,3], [67,1.5],[69,.5],[67,1],[64,3],
    [74,2],[74,1],[71,3], [72,2],[72,1],[67,3],
    [69,2],[69,1],[72,1.5],[71,.5],[69,1], [67,1.5],[69,.5],[67,1],[64,3],
    [69,2],[69,1],[72,1.5],[71,.5],[69,1], [67,1.5],[69,.5],[67,1],[64,3],
    [74,2],[74,1],[77,1.5],[74,.5],[71,1], [72,3],[76,3],
    [72,1],[67,1],[64,1],[67,1.5],[65,.5],[62,1], [60,6],
];
const beat = .57;
let context, master, timer, nextNote, noteIndex = 0, beatCount = 0, enabled = true, unlocked = false;
try { enabled = localStorage.getItem('christmas-v2:music') !== 'off'; } catch {}

function ensureContext() {
    if (context) return context;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = enabled ? .42 : 0;
    master.connect(context.destination);
    return context;
}

function tone(note, start, duration, velocity = .12, bell = false) {
    if (!context || !master) return;
    const fundamental = 440 * Math.pow(2, (note - 69) / 12);
    for (const [ratio, volume, decay] of (bell ? [[1,1,.7],[2.01,.26,.32],[3.01,.10,.18]] : [[1,1,.7],[2,.26,.28],[3,.08,.14]])) {
        const osc = context.createOscillator();
        const envelope = context.createGain();
        const end = start + Math.max(.12, Math.min(duration + .7, bell ? 1.4 : 2.5) * (decay + .4));
        osc.type = 'sine'; osc.frequency.value = fundamental * ratio;
        envelope.gain.setValueAtTime(.0001, start);
        envelope.gain.exponentialRampToValueAtTime(Math.max(.0002, velocity * volume), start + .018);
        envelope.gain.exponentialRampToValueAtTime(.0001, end);
        osc.connect(envelope); envelope.connect(master);
        osc.start(start); osc.stop(end + .02);
        osc.onended = () => { osc.disconnect(); envelope.disconnect(); };
    }
}

function schedule() {
    if (!enabled || !context || context.state !== 'running') return;
    if (nextNote < context.currentTime - .2) nextNote = context.currentTime + .08;
    while (nextNote < context.currentTime + .23) {
        const [note, length] = notes[noteIndex];
        tone(note, nextNote, length * beat, .095);
        if (beatCount % 3 < .01) {
            const bass = note > 71 ? 43 : 48;
            tone(bass, nextNote, 2.7 * beat, .041);
            tone(bass + 7, nextNote + .56, 1.4 * beat, .026);
        }
        beatCount += length;
        nextNote += length * beat;
        noteIndex = (noteIndex + 1) % notes.length;
        if (!noteIndex) { nextNote += 1.7; beatCount = 0; }
    }
}

async function startMusic() {
    if (!enabled || !ensureContext()) return false;
    try { await context.resume(); } catch { return false; }
    if (!enabled || context.state !== 'running') return false;
    master.gain.setTargetAtTime(.42, context.currentTime, .055);
    if (!timer) {
        nextNote = context.currentTime + .08;
        timer = setInterval(schedule, 90);
        schedule();
    }
    return true;
}

export async function unlockMusic() {
    if (!enabled || isMusicPlaying()) return isMusicPlaying();
    unlocked = true;
    return startMusic();
}

export async function toggleMusic() {
    if (unlocked && enabled && context?.state === 'running') {
        enabled = false;
        clearInterval(timer); timer = null;
        master.gain.setTargetAtTime(0, context.currentTime, .06);
    } else {
        enabled = true; unlocked = true;
        await startMusic();
    }
    try { localStorage.setItem('christmas-v2:music', enabled ? 'on' : 'off'); } catch {}
    return isMusicPlaying();
}

export function isMusicPlaying() {
    return Boolean(enabled && context?.state === 'running' && timer);
}

export function chime(gift = false) {
    if (!isMusicPlaying()) return;
    const start = context.currentTime + .01;
    const melody = gift ? [72, 76, 79, 84] : [84, 88];
    melody.forEach((note, i) => tone(note, start + i * .085, .65, gift ? .058 : .026, true));
}
