import { clamp, mix, tint, type LightingState, type Ramp } from "./lighting";
import type { WeatherState } from "./weather";

export function weatherLighting(light: LightingState, weather: WeatherState): LightingState {
  const { cover, cloudOpacity, fog, rain, snow, storm } = weather;
  if (cover + fog + rain + snow + storm === 0) return light;

  const shield = clamp(cover * mix(0.34, 0.88, cloudOpacity) + storm * 0.15);
  const ambient = light.ambient * (1 - shield * 0.29 - rain * 0.12);
  const cool = clamp(shield * 0.65 + rain * 0.28 + snow * 0.31);
  const daylightVeil = tint(tint([174, 190, 198], [132, 151, 162], rain * 0.76), [190, 207, 217], snow * 0.77);
  const veil = tint([45, 54, 79], daylightVeil, light.ambient);
  const duskMist = tint(light.mist, light.sunColor, light.sun.glow * 0.27);
  const mist = tint(tint(duskMist, veil, cool * 0.61), [212, 224, 229], snow * light.ambient * 0.35);
  const sky: Ramp = [
    tint(light.sky[0], veil, cool * 0.73),
    tint(light.sky[1], veil, cool * 0.80),
    tint(tint(light.sky[2], veil, cool * 0.76), mist, fog * 0.18),
  ];
  const shadow = tint([19, 28, 39], [52, 72, 84], light.ambient);
  return {
    ...light, sky, mist, ambient, haze: clamp(light.haze + fog * 0.20 + shield * 0.10),
    terrainWeather: { veil, shadow, cool, fog, snow },
    sun: { ...light.sun, visible: light.sun.visible * (1 - clamp(shield * 1.26 + fog * 0.12)),
      glow: light.sun.glow * (1 - shield * 0.83) },
    moon: { ...light.moon, visible: light.moon.visible * (1 - clamp(shield * 1.20 + fog * 0.08)),
      glow: light.moon.glow * (1 - shield * 0.78) },
    stars: light.stars * (1 - clamp(cover * (0.63 + cloudOpacity * 0.48) + storm * 0.13)),
  };
}
