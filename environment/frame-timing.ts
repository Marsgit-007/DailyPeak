const hz60 = 1000 / 60;
const historySize = 120;

export type FrameSummary = {
  fps: number;
  median: number;
  p95: number;
  dropped: number;
  samples: number[];
};

/** Measurements use the raw visible callback interval. Simulation uses a separate bounded delta. */
export class FrameHistory {
  private readonly intervals = new Float32Array(historySize);
  private index = 0;
  private count = 0;

  record(milliseconds: number) {
    if (!(milliseconds > 0)) return;
    this.intervals[this.index] = milliseconds;
    this.index = (this.index + 1) % historySize;
    this.count = Math.min(historySize, this.count + 1);
  }

  reset() {
    this.index = 0;
    this.count = 0;
  }

  snapshot(): FrameSummary {
    const samples = Array.from({ length: this.count }, (_, index) =>
      this.intervals[(this.index - this.count + historySize + index) % historySize]);
    const sorted = samples.slice().sort((a, b) => a - b);
    const total = samples.reduce((sum, value) => sum + value, 0);
    return {
      samples,
      fps: total ? samples.length * 1000 / total : 0,
      median: sorted[Math.floor(sorted.length / 2)] ?? 0,
      p95: sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0,
      dropped: samples.reduce((sum, value) => sum + Math.max(0, Math.round(value / hz60) - 1), 0),
    };
  }
}

/** Advance the deadline on a fixed grid. Late callbacks skip expired slots without shifting later slots. */
export class PaintCadence {
  private next = 0;
  private rate = 0;

  due(now: number, rate: number, explicit = false) {
    const period = 1 / rate;
    if (explicit || this.rate !== rate) {
      this.rate = rate;
      this.next = now + period;
      return true;
    }
    if (now + 0.0018 < this.next) return false;
    const slots = Math.max(1, Math.floor((now + 0.0018 - this.next) / period) + 1);
    this.next += slots * period;
    return true;
  }
}

export const qualityLevels = ["low", "balanced", "high"] as const;
export type QualityTier = typeof qualityLevels[number];
export const densityFor: Record<QualityTier, number> = { high: 1, balanced: 0.70, low: 0.49 };
export const qualityName: Record<QualityTier, string> = { high: "High", balanced: "Medium", low: "Low" };

export class AdaptiveQuality {
  private ceiling = 2;
  private level = 2;
  private windowSeconds = 0;
  private late = 0;
  private healthySeconds = 0;
  private cooldown = 0;

  get current() { return qualityLevels[this.level]; }

  setCeiling(tier: QualityTier) {
    const next = qualityLevels.indexOf(tier);
    if (next === this.ceiling) return;
    this.ceiling = next;
    this.reset();
  }

  reset() {
    this.level = this.ceiling;
    this.windowSeconds = 0;
    this.late = 0;
    this.healthySeconds = 0;
    this.cooldown = 0;
  }

  suspend() {
    this.windowSeconds = 0;
    this.late = 0;
    this.healthySeconds = 0;
  }

  sample(seconds: number) {
    if (seconds <= 0) return;
    const bounded = Math.min(seconds, 0.10);
    this.windowSeconds += bounded;
    this.cooldown = Math.max(0, this.cooldown - bounded);
    if (seconds >= 0.024) this.late += bounded;
    if (this.windowSeconds < 3) return;

    const ratio = this.late / this.windowSeconds;
    this.healthySeconds = ratio <= 0.04 ? this.healthySeconds + this.windowSeconds : 0;
    if (this.cooldown === 0 && ratio > 0.24 && this.level > 0) {
      this.level--;
      this.cooldown = 6;
      this.healthySeconds = 0;
    } else if (this.cooldown === 0 && this.healthySeconds >= 18 && this.level < this.ceiling) {
      this.level++;
      this.cooldown = 10;
      this.healthySeconds = 0;
    }
    this.windowSeconds = 0;
    this.late = 0;
  }
}
