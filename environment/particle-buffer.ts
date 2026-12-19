import type { QualityTier } from "./frame-timing";

export const particleMargin = 80;
export const particleSpan = 1000 + particleMargin * 2;
const ratioFor: Record<QualityTier, number> = { high: 1.7, balanced: 1.30, low: 1.0 };

export type ParticleStroke = {
  rain: (x: number, y: number, dx: number, length: number) => void;
  snow: (x: number, y: number, rx: number, ry: number) => void;
  leaf: (x: number, y: number, width: number) => void;
};

export function bindParticleBuffer(canvas: HTMLCanvasElement, viewWidth: number, viewHeight: number, depth: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const xScale = viewWidth / 1000;
  const yScale = viewHeight / 1000;
  const cssWidth = particleSpan * xScale;
  const cssHeight = particleSpan * yScale;
  let painted = true;
  const stroke: ParticleStroke = {
    rain(x, y, dx, length) {
      const px = (x + particleMargin) * xScale;
      const py = (y + particleMargin) * yScale;
      ctx.moveTo(px, py);
      ctx.lineTo(px - dx * xScale, py - length * yScale);
    },
    snow(x, y, rx, ry) {
      const width = rx * xScale;
      const cx = (x + particleMargin) * xScale + width;
      const cy = (y + particleMargin) * yScale;
      ctx.moveTo(cx + width, cy);
      ctx.ellipse(cx, cy, width, ry * yScale, 0, 0, Math.PI * 2);
    },
    leaf(x, y, w) {
      const px = (x + particleMargin) * xScale;
      const py = (y + particleMargin) * yScale;
      const width = w * xScale;
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + width, py - 3 * yScale, px + width * 1.9, py + yScale);
      ctx.quadraticCurveTo(px + width * 0.9, py + 7 * yScale, px, py);
      ctx.closePath();
    },
  };
  return {
    begin(quality: QualityTier, active: boolean) {
      if (!active && !painted) return;
      const ratio = Math.min(window.devicePixelRatio || 1, ratioFor[quality]);
      const width = Math.max(1, Math.round(cssWidth * ratio));
      const height = Math.max(1, Math.round(cssHeight * ratio));
      if (active && (canvas.width !== width || canvas.height !== height)) {
        canvas.width = width;
        canvas.height = height;
      } else if (painted) {
        ctx.resetTransform();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      ctx.setTransform(canvas.width / cssWidth, 0, 0, canvas.height / cssHeight, 0, 0);
      painted = active;
    },
    path() {
      ctx.beginPath();
      return stroke;
    },
    draw(kind: "rain" | "snow" | "leaves", color: string, opacity: number) {
      ctx.globalAlpha = opacity;
      if (kind === "rain") {
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.91 + depth * 0.45;
        ctx.lineCap = "round";
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    },
    count(total: number) {
      const count = String(total);
      if (canvas.dataset.particleCount !== count) canvas.dataset.particleCount = count;
    },
  };
}
