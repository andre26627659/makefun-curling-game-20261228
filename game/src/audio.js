// Procedural arena sound: no audio files, no network, everything synthesized.
export class SoundBank {
  constructor() {
    this.context = null;
    this.enabled = true;
    this.slideGain = null;
    this.sweepGain = null;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensureStarted() {
    if (!this.enabled) return false;
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return false;
      this.context = new AudioCtor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.72;
      this.master.connect(this.context.destination);
      this.slideGain = this.makeNoiseLoop(420, 0);
      this.sweepGain = this.makeNoiseLoop(1800, 0);
    }
    if (this.context.state === 'suspended') this.context.resume();
    return true;
  }

  makeNoiseLoop(filterFrequency, initialGain) {
    const seconds = 2;
    const buffer = this.context.createBuffer(1, this.context.sampleRate * seconds, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    filter.Q.value = 0.7;
    const gain = this.context.createGain();
    gain.gain.value = initialGain;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return gain;
  }

  setSlide(speed, sweeping) {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime;
    this.slideGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0045), now, 0.08);
    this.sweepGain.gain.setTargetAtTime(sweeping ? 0.11 : 0, now, 0.05);
  }

  stopSlide() {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.slideGain.gain.setTargetAtTime(0, now, 0.06);
    this.sweepGain.gain.setTargetAtTime(0, now, 0.06);
  }

  tone(frequency, duration = 0.16, type = 'sine', volume = 0.12, delay = 0) {
    if (!this.ensureStarted()) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  click() { this.tone(660, 0.07, 'triangle', 0.06); }
  release() { this.tone(196, 0.22, 'sine', 0.10); this.tone(392, 0.16, 'triangle', 0.05, 0.04); }

  collision(power) {
    if (!this.ensureStarted()) return;
    const volume = Math.min(0.34, 0.06 + power * 0.025);
    this.tone(1180 + power * 24, 0.09, 'square', volume * 0.35);
    this.tone(310, 0.13, 'sine', volume);
  }

  score(points) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < Math.min(4, 1 + points); i++) this.tone(notes[i], 0.34, 'triangle', 0.11, i * 0.11);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this.stopSlide();
      this.stopMusic();
    }
    return this.enabled;
  }

  startMusic() {
    if (!this.ensureStarted() || this.musicTimer) return;
    const progression = [220, 261.63, 329.63, 392, 349.23, 293.66, 261.63, 196];
    const play = () => {
      if (!this.enabled) return;
      const root = progression[this.musicStep % progression.length];
      this.tone(root, 1.7, 'sine', 0.025);
      this.tone(root * 1.5, 1.5, 'triangle', 0.016, 0.08);
      this.musicStep++;
    };
    play();
    this.musicTimer = window.setInterval(play, 1900);
  }

  stopMusic() {
    if (this.musicTimer) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
