import type { Journey } from "./journeys";

export type ClockFrame = Readonly<{ hour: number; elapsed: number }>;
type ClockListener = (frame: ClockFrame, animated: boolean) => void;

export class LightingClock {
  private frame: ClockFrame;
  private direction = 1;
  private listeners = new Set<ClockListener>();

  constructor(hour: number) {
    this.frame = { hour, elapsed: 0 };
  }

  getFrame = () => this.frame;

  subscribe = (listener: ClockListener) => {
    this.listeners.add(listener);
    listener(this.frame, false);
    return () => { this.listeners.delete(listener); };
  };

  private publish(frame: ClockFrame, animated = false) {
    this.frame = frame;
    this.listeners.forEach((listener) => listener(frame, animated));
  }

  seek(hour: number) {
    this.direction = 1;
    this.publish({ ...this.frame, hour });
  }

  restart(hour: number) {
    this.direction = 1;
    this.publish({ hour, elapsed: 0 });
  }

  advance(seconds: number, speed: number, journey: Journey, loop: boolean) {
    const { start, end } = journey;
    const span = end - start;
    const origin = Math.min(end, Math.max(start, this.frame.hour));
    const distance = seconds * speed * span / journey.seconds;
    let hour = origin + distance * this.direction;
    if (loop) {
      if (span === 24) {
        hour = start + (((hour - start) % span) + span) % span;
      } else if (hour > end || hour < start) {
        const unfolded = this.direction === 1 ? origin - start : 2 * span - (origin - start);
        const position = (unfolded + distance) % (2 * span);
        this.direction = position < span ? 1 : -1;
        hour = start + (position < span ? position : 2 * span - position);
      }
    } else {
      this.direction = 1;
      hour = Math.min(end, origin + distance);
    }
    this.publish({ hour, elapsed: this.frame.elapsed + seconds }, true);
    return !loop && hour >= end;
  }
}

export function formatTime(hour: number) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
