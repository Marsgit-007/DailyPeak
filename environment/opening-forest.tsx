import { memo, useId } from "react";
import { seededRandom } from "./terrain";

// Near firs frame the valley. Keep each stand in one path and let the
// approach move the two banks past the viewer.
export const OpeningForest = memo(function OpeningForest({ aspect, seed }: { aspect: number; seed: string }) {
  const id = useId();
  const random = seededRandom(seed + "/treeline");
  const stand = (near: boolean) => {
    const heightAt = (x: number) => (near ? 961 : 900) - (near ? 148 : 191) * Math.pow(Math.abs(x - 515) / 515, 1.35)
      + Math.sin(x * .013) * 24 + Math.sin(x * .032) * 6;
    let path = "M-20 1030";
    let pines = "";
    for (let x = -20; x <= 1020; x += 4) {
      const y = heightAt(x);
      path += `L${x} ${y.toFixed(1)}`;
      const h = (12 + random() ** 2 * (near ? 175 : 74)) * (.12 + Math.abs(x - 500) / 470);
      const w = h * (.12 + random() * .07) / aspect;
      pines += `M${x} ${(y-h).toFixed(1)}`;
      for (const direction of [1,-1]) {
        const points = [[.43,.35],[.19,.31],[.69,.63],[.4,.57],[1,.91],[.16,.86],[.14,1.12]];
        for (const [u,v] of direction > 0 ? points : points.reverse())
          pines += `L${(x+direction*w*u).toFixed(1)} ${(y+h*(v-1)).toFixed(1)}`;
      }
      pines += "Z";
    }
    return path + "V1030Z" + pines;
  };
  return <g data-opening-forest="">
    <defs>
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor="#233349" stopOpacity=".85"/>
        <stop offset="1" stopColor="#101d30"/>
      </linearGradient>
    </defs>
    <path d={stand(false)} fill="#2a324a" opacity=".78"/>
    <path d={stand(true)} fill={`url(#${id})`}/>
  </g>;
});
