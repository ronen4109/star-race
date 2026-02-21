export class AudioManager {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) {
      return;
    }

    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        return;
      }

      this.ctx = new Ctx();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      this.unlocked = this.ctx.state === 'running' || this.ctx.state === 'suspended';
    } catch {
      this.unlocked = false;
      this.ctx = null;
    }
  }

  beep({ frequency = 880, durationMs = 100, gain = 0.04, type = 'square' } = {}) {
    if (!this.ctx || !this.unlocked) {
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.value = frequency;

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

    osc.connect(amp);
    amp.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  }

  playCountdown(stepText) {
    if (stepText === 'צא!') {
      this.beep({ frequency: 1200, durationMs: 140, gain: 0.05, type: 'triangle' });
      return;
    }

    this.beep({ frequency: 780, durationMs: 90, gain: 0.04, type: 'square' });
  }

  playTap() {
    this.beep({ frequency: 980, durationMs: 55, gain: 0.03, type: 'sine' });
  }
}
