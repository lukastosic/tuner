const STRINGS = [
  { label: '6E', note: 'E2', freq: 82.41 },
  { label: '5A', note: 'A2', freq: 110.00 },
  { label: '4D', note: 'D3', freq: 146.83 },
  { label: '3G', note: 'G3', freq: 196.00 },
  { label: '2B', note: 'B3', freq: 246.94 },
  { label: '1E', note: 'E4', freq: 329.63 },
];

const NOISE_FLOOR = 0.01;
const FFT_SIZE = 2048;
const CENTS_RANGE = 50;
const IN_TUNE_CENTS = 5;

let audioCtx = null;
let analyser = null;
let stream = null;
let rafId = null;
let selectedString = null;
let smoothedCents = 0;
let smoothedFreq = 0;

const startBtn = document.getElementById('start-btn');
const stringBtns = document.querySelectorAll('.string-btn');
const detectedFreqEl = document.getElementById('detected-freq');
const targetFreqEl = document.getElementById('target-freq');
const centsEl = document.getElementById('cents-display');
const noteEl = document.getElementById('detected-note');
const needle = document.getElementById('needle');
const needleGroup = document.getElementById('needle-group');
const statusEl = document.getElementById('status');

stringBtns.forEach((btn, i) => {
  btn.addEventListener('click', () => {
    stringBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedString = STRINGS[i];
    targetFreqEl.textContent = selectedString.freq.toFixed(2) + ' Hz';
  });
});

startBtn.addEventListener('click', () => {
  if (rafId) {
    stopTuner();
  } else {
    startTuner();
  }
});

async function startTuner() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    audioCtx = new AudioContext();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.smoothingTimeConstant = 0;

    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);

    startBtn.textContent = 'Stop';
    startBtn.classList.add('active');
    statusEl.textContent = 'Listening...';
    statusEl.className = 'status listening';

    tick();
  } catch (e) {
    statusEl.textContent = 'Mic access denied.';
    statusEl.className = 'status error';
  }
}

function stopTuner() {
  cancelAnimationFrame(rafId);
  rafId = null;
  if (stream) stream.getTracks().forEach(t => t.stop());
  if (audioCtx) audioCtx.close();
  stream = null; audioCtx = null; analyser = null;
  startBtn.textContent = 'Start';
  startBtn.classList.remove('active');
  statusEl.textContent = 'Press Start to begin';
  statusEl.className = 'status';
  setNeedle(0, false);
  detectedFreqEl.textContent = '-- Hz';
  centsEl.textContent = '--';
  noteEl.textContent = '--';
}

function tick() {
  rafId = requestAnimationFrame(tick);

  const buf = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf);

  const rms = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
  if (rms < NOISE_FLOOR) {
    setNeedle(0, false);
    detectedFreqEl.textContent = '-- Hz';
    centsEl.textContent = '--';
    noteEl.textContent = '--';
    return;
  }

  const freq = autocorrelate(buf, audioCtx.sampleRate);
  if (!freq) return;

  smoothedFreq = smoothedFreq ? smoothedFreq * 0.8 + freq * 0.2 : freq;

  const target = selectedString || nearestString(smoothedFreq);
  const cents = 1200 * Math.log2(smoothedFreq / target.freq);

  smoothedCents = smoothedCents * 0.6 + cents * 0.4;

  detectedFreqEl.textContent = smoothedFreq.toFixed(2) + ' Hz';
  noteEl.textContent = nearestNoteName(smoothedFreq);
  centsEl.textContent = (smoothedCents >= 0 ? '+' : '') + smoothedCents.toFixed(1) + '¢';

  if (!selectedString) {
    targetFreqEl.textContent = target.freq.toFixed(2) + ' Hz (' + target.note + ')';
  }

  const inTune = Math.abs(smoothedCents) <= IN_TUNE_CENTS;
  setNeedle(smoothedCents, inTune);
}

function autocorrelate(buf, sampleRate) {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < NOISE_FLOOR) return null;

  // Find first zero-crossing (going down)
  let start = 0;
  for (let i = 1; i < n / 2; i++) {
    if (buf[i - 1] > 0 && buf[i] <= 0) { start = i; break; }
  }

  const trimmed = buf.slice(start);
  const len = trimmed.length;
  const corr = new Float32Array(len);

  for (let lag = 0; lag < len; lag++) {
    let s = 0;
    for (let i = 0; i < len - lag; i++) s += trimmed[i] * trimmed[i + lag];
    corr[lag] = s;
  }

  // Find first dip then first peak
  let d = 0;
  while (d < len && corr[d] > corr[d + 1]) d++;
  let maxVal = -Infinity, maxLag = -1;
  for (let i = d; i < len; i++) {
    if (corr[i] > maxVal) { maxVal = corr[i]; maxLag = i; }
  }
  if (maxLag === -1 || maxLag === 0) return null;

  // Parabolic interpolation for sub-sample accuracy
  let better = maxLag;
  if (maxLag > 0 && maxLag < len - 1) {
    const x0 = corr[maxLag - 1], x1 = corr[maxLag], x2 = corr[maxLag + 1];
    better = maxLag + (x2 - x0) / (2 * (2 * x1 - x0 - x2));
  }

  return sampleRate / better;
}

function nearestString(freq) {
  return STRINGS.reduce((best, s) =>
    Math.abs(Math.log2(freq / s.freq)) < Math.abs(Math.log2(freq / best.freq)) ? s : best
  );
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function nearestNoteName(freq) {
  const semitones = Math.round(12 * Math.log2(freq / 261.63)); // relative to C4
  const octave = 4 + Math.floor((semitones + 9) / 12);
  const note = NOTES[((semitones % 12) + 12) % 12];
  return note + octave;
}

// needle: cents in [-CENTS_RANGE, CENTS_RANGE], maps to [-90, 90] degrees
function setNeedle(cents, inTune) {
  const clamped = Math.max(-CENTS_RANGE, Math.min(CENTS_RANGE, cents));
  const deg = (clamped / CENTS_RANGE) * 90;
  needleGroup.style.transform = `rotate(${deg}deg)`;

  if (inTune) {
    needle.style.stroke = '#4ade80';
    document.getElementById('center-dot').style.fill = '#4ade80';
  } else {
    const intensity = Math.abs(clamped) / CENTS_RANGE;
    const r = Math.round(255 * Math.min(1, intensity * 2));
    const g = Math.round(200 * Math.max(0, 1 - intensity * 1.5));
    needle.style.stroke = `rgb(${r},${g},60)`;
    document.getElementById('center-dot').style.fill = `rgb(${r},${g},60)`;
  }
}
