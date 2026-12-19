import type { MountainGeometry, Point } from "./main-mountain";

export const cameraPresets = {
  base: "Base Camp View",
  ridge: "Ridge View",
  summit: "Summit View",
  full: "Full Mountain View",
} as const;

export type Framing = keyof typeof cameraPresets;
export type CameraSettings = { framing: Framing; horizontal: number; vertical: number; zoom: number };
export const defaultCamera: CameraSettings = { framing: "base", horizontal: 0, vertical: 0, zoom: 100 };

export type WorldCamera = {
  target: Point;
  scale: number;
  screenX: number;
  screenY: number;
  width: number;
  height: number;
};

export function mountainCamera(world: MountainGeometry, settings: CameraSettings,
  { width, height }: { width: number; height: number }): WorldCamera {
  const { bounds, anchors } = world;
  const full = settings.framing === "full";
  const alpine = Boolean(world.alpine);
  const narrow = Math.max(0, Math.min(1, (1.2 - width / height) / .64));
  const frame = settings.framing;
  const target = frame === "full" ? { x: (bounds.left + bounds.right) / 2, elevation: (bounds.bottom + bounds.top) / 2 } : anchors[frame];
  const adjusted = {
    x: target.x + (bounds.right - bounds.left) * settings.horizontal / 200,
    elevation: target.elevation + world.height * settings.vertical / 200,
  };
  const ridgeHeight = alpine ? .50 : .46;
  const visibleHeight = frame === "base" ? .40 + narrow * .12 : frame === "ridge" ? ridgeHeight + narrow * .09 : .48 + narrow * .15;
  // In portrait the near apron can reach the screen edges while the mountain crest stays within frame.
  const fullWidth = alpine ? .84 + narrow * .37 : .68 + narrow * .22;
  const fullHeight = alpine ? .73 : .64;
  const framingScale = full ? Math.min(width * fullWidth / (bounds.right - bounds.left),
    height * fullHeight / (bounds.top - bounds.bottom)) : height / (visibleHeight * world.height);
  const ridgeX = alpine ? .36 - narrow * .17 : .49 - narrow * .15;
  const summitX = alpine ? .50 - narrow * .11 : .56 - narrow * .12;
  return {
    target: adjusted, width, height, scale: framingScale * settings.zoom / 100,
    screenX: full ? .50 : frame === "base" ? .47 + narrow * .04 : frame === "ridge" ? ridgeX : summitX,
    screenY: full ? (alpine ? .56 : .58) : frame === "base" ? .70 : frame === "ridge" ? .64 : .29 + narrow * .085,
  };
}

export function project(camera: WorldCamera, p: Point) {
  return {
    x: camera.screenX * 1000 + (p.x - camera.target.x) * camera.scale * 1000 / camera.width,
    y: camera.screenY * 1000 - (p.elevation - camera.target.elevation) * camera.scale * 1000 / camera.height,
  };
}

export function cameraTransform(camera: WorldCamera) {
  const origin = project(camera, { x: 0, elevation: 0 });
  return `matrix(${camera.scale * 1000 / camera.width} 0 0 ${camera.scale * 1000 / camera.height} ${origin.x} ${origin.y})`;
}
