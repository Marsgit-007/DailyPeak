export type AnswerOutcome = "correct" | "incorrect" | "duplicate";
export type KineticCue = "correct answer" | "incorrect answer" | "momentum increase" | "momentum interruption"
  | "high-speed ascent" | "cloud passage" | "arrival at next stage";

export const kineticPresets = {
  "One correct": "C", "Three correct": "CCC", "Five correct": "CCCCC", "Seven correct": "CCCCCCC", "Ten correct": "CCCCCCCCCC",
  "Alternating": "CICICICICI", "Strong start, then slips": "CCCCCCIIIC", "Recovery": "IICCCCCCCC", "Unsuccessful": "IIIIIIIIII",
};
export const defaultKinetic = {
  magnification: 2, gain: 10, loss: 10, interval: 300, acceleration: 22, velocity: 17,
  deceleration: 65, momentum: 1.24, atmosphere: 75, indicator: true, metres: true, mountainHeight: 3200,
};
export type KineticOptions = typeof defaultKinetic;
type MotionOptions = Pick<KineticOptions, "velocity" | "acceleration" | "deceleration" | "momentum">;

export function parseOutcomes(text: string): AnswerOutcome[] | undefined {
  const input = text.toUpperCase().replace(/[\s,]+/g, "");
  if (!/^[CID]{1,10}$/.test(input)) return undefined;
  return [...input].map((answer) => answer === "C" ? "correct" : answer === "I" ? "incorrect" : "duplicate");
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const approach = (value: number, target: number, amount: number) => value + clamp(target - value, -amount, amount);

/** Movement accepts authoritative world elevations. The Lab ledger is a separate preview adapter. */
export class KineticAscent {
  elevation: number;
  target: number;
  velocity = 0;
  targetVelocity = 0;
  streak = 0;
  private fast = false;
  private cloud = false;

  constructor(readonly min: number, readonly max: number, readonly height: number, start: number,
    private readonly onCue?: (cue: KineticCue) => void) {
    this.elevation = this.target = clamp(start, min, max);
  }

  moveTo(target: number, outcome?: AnswerOutcome) {
    if (!Number.isFinite(target)) return;
    this.target = clamp(target, this.min, this.max);
    if (outcome === "correct") {
      this.onCue?.("correct answer");
      if (++this.streak > 1) this.onCue?.("momentum increase");
    } else if (outcome === "incorrect") {
      this.onCue?.("incorrect answer");
      if (this.streak) this.onCue?.("momentum interruption");
      this.streak = 0;
    }
  }

  reportCloud(strength: number) {
    if (strength < .10) this.cloud = false;
    if (strength > .22 && !this.cloud) {
      this.cloud = true;
      this.onCue?.("cloud passage");
    }
  }

  arrived() {
    if (this.elevation === this.max) this.onCue?.("arrival at next stage");
  }

  step(seconds: number, options: MotionOptions, reduced: boolean) {
    if (reduced) {
      this.elevation = this.target;
      this.velocity = this.targetVelocity = 0;
      return;
    }
    const maximum = this.height * options.velocity / 100;
    const braking = this.height * options.deceleration / 100;
    const momentum = Math.min(4, options.momentum ** Math.max(0, this.streak - 1));
    const acceleration = this.height * options.acceleration / 100 * momentum;
    let remaining = clamp(seconds, 0, .10);
    while (remaining > 0) {
      const dt = Math.min(remaining, 1 / 120);
      remaining -= dt;
      const distance = this.target - this.elevation;
      const cruise = maximum * (distance < 0 ? .40 : Math.min(1, .37 * momentum));
      this.targetVelocity = Math.sign(distance) * Math.min(cruise, Math.sqrt(2 * braking * Math.abs(distance)));
      const slowing = this.velocity * this.targetVelocity <= 0 || Math.abs(this.velocity) > Math.abs(this.targetVelocity);
      const velocity = approach(this.velocity, this.targetVelocity, dt * (slowing ? braking : acceleration));
      const next = this.elevation + (this.velocity + velocity) * .5 * dt;
      const reached = distance === 0 || (this.target - next) * distance <= 0 || (Math.abs(distance) < .002 && Math.abs(velocity) < .15);
      this.elevation = reached ? this.target : clamp(next, this.min, this.max);
      this.velocity = reached || next < this.min || next > this.max ? 0 : velocity;
      if (reached) this.targetVelocity = 0;
    }
    if (this.velocity > maximum * .78 && !this.fast) {
      this.fast = true;
      this.onCue?.("high-speed ascent");
    } else if (this.velocity < maximum * .55) this.fast = false;
  }
}

export function simulateElevation(min: number, max: number, balance: number) {
  return min + (max - min) * clamp(balance, 0, 100) / 100;
}
