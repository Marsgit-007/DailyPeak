import type { QualityTier } from "./frame-timing";

type Lobe = { x: number; y: number; rx: number; ry: number };
type Shape = { lobes: Lobe[]; soft?: boolean };
type Sprite = {
  x: number; y: number; width: number; height: number;
  mask: HTMLCanvasElement; tint: CanvasRenderingContext2D; color: string;
};

const sprites = new WeakMap<Shape, Sprite>();
const brushes = new Map<boolean, HTMLCanvasElement>();

function maskBrush(soft: boolean) {
  const cached = brushes.get(soft);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(80, 80, 0, 80, 80, 80);
  gradient.addColorStop(0, `rgba(255,255,255,${soft ? .82 : .99})`);
  gradient.addColorStop(.36, `rgba(255,255,255,${soft ? .56 : .88})`);
  gradient.addColorStop(.67, `rgba(255,255,255,${soft ? .19 : .42})`);
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 160, 160);
  brushes.set(soft, canvas);
  return canvas;
}

function getSprite(shape: Shape, color: string) {
  let sprite = sprites.get(shape);
  if (!sprite) {
    const x = Math.floor(Math.min(...shape.lobes.map(lobe => lobe.x - lobe.rx))) - 2;
    const y = Math.floor(Math.min(...shape.lobes.map(lobe => lobe.y - lobe.ry))) - 2;
    const width = Math.ceil(Math.max(...shape.lobes.map(lobe => lobe.x + lobe.rx))) + 2 - x;
    const height = Math.ceil(Math.max(...shape.lobes.map(lobe => lobe.y + lobe.ry))) + 2 - y;
    const mask = document.createElement("canvas");
    mask.width = Math.ceil(width * 0.30);
    mask.height = Math.ceil(height * 0.30);
    const ctx = mask.getContext("2d")!;
    const brush = maskBrush(Boolean(shape.soft));
    ctx.setTransform(mask.width / width, 0, 0, mask.height / height, 0, 0);
    shape.lobes.forEach(({ x: centerX, y: centerY, rx, ry }, index) => {
      ctx.globalAlpha = index % 2 ? 0.77 : 0.88;
      ctx.drawImage(brush, centerX - rx - x, centerY - ry - y, 2 * rx, 2 * ry);
    });
    const tinted = document.createElement("canvas");
    tinted.width = mask.width;
    tinted.height = mask.height;
    sprite = { x, y, width, height, mask, tint: tinted.getContext("2d")!, color: "" };
    sprites.set(shape, sprite);
  }
  if (sprite.color !== color) {
    const { tint, mask } = sprite;
    tint.globalCompositeOperation = "copy";
    tint.drawImage(mask, 0, 0);
    tint.globalCompositeOperation = "source-in";
    tint.fillStyle = color;
    tint.fillRect(0, 0, mask.width, mask.height);
    sprite.color = color;
  }
  return sprite;
}

const bufferRatio: Record<QualityTier, number> = { high: 1.20, balanced: 0.88, low: 0.66 };

export function bindFogBuffer(canvas: HTMLCanvasElement, width: number, height: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let wasDrawn = true;
  let ready = false;
  let ratio = 0;

  return {
    begin(tier: QualityTier) {
      if (wasDrawn) {
        ctx.resetTransform();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      ratio = Math.min(window.devicePixelRatio || 1, bufferRatio[tier]);
      ready = false;
      wasDrawn = false;
    },
    draw(bank: Shape, x: number, y: number, sx: number, sy: number, alpha: number, color: string) {
      if (!ready) {
        const w = Math.max(1, Math.round(width * ratio));
        const h = Math.max(1, Math.round(height * ratio));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.setTransform(w / 1000, 0, 0, h / 1000, 0, 0);
        ready = true;
      }
      const sprite = getSprite(bank, color);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite.tint.canvas, x + sprite.x * sx, y + sprite.y * sy, sprite.width * sx, sprite.height * sy);
      wasDrawn = true;
    },
  };
}
