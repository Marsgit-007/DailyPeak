"use client";

import { memo, useLayoutEffect, useRef } from "react";
import { goatDesigns, type GoatConcept, type GoatDesign, type GoatLimb } from "./goat-designs";
import { goatExpression, goatLeg, goatScale, goatSilhouetteHeight, goatStep, previewGoat,
  type GoatAnimation, type GoatClip, type GoatOptions } from "./goat-motion";
import { soften, traversalFocus, type VerticalTraversal } from "./vertical-traversal";

const fixed = (n: number) => n.toFixed(2);
const pair = (x: number, y: number) => `${fixed(x)} ${fixed(y)}`;
const move = (x: number, y: number) => `translate(${pair(x, y)})`;
const rotate = (angle: number, x: number, y: number) => `rotate(${fixed(angle)} ${x} ${y})`;

// Draw a single fleece outline over the existing two-bone rig.
function legOutline(leg: ReturnType<typeof goatLeg>, limb: GoatLimb) {
  const upper = leg.upper * Math.PI / 180;
  const lower = leg.lower * Math.PI / 180;
  const sx = Math.cos(upper), sy = Math.sin(upper);
  const fx = Math.cos(lower), fy = Math.sin(lower);
  const kx = (sx + fx) * limb.knee * .5, ky = (sy + fy) * limb.knee * .5;
  const ankleY = leg.footY - 2.2;
  const hipA = pair(leg.x + sx * limb.shoulder, leg.y + sy * limb.shoulder);
  const hipB = pair(leg.x - sx * limb.shoulder, leg.y - sy * limb.shoulder);
  const ankleA = pair(leg.footX + fx * limb.ankle, ankleY + fy * limb.ankle);
  const ankleB = pair(leg.footX - fx * limb.ankle, ankleY - fy * limb.ankle);
  return `M${hipA}Q${pair(leg.kneeX + kx, leg.kneeY + ky)} ${ankleA}
    Q${pair(leg.footX, leg.footY + 1)} ${ankleB}Q${pair(leg.kneeX - kx, leg.kneeY - ky)} ${hipB}Z`;
}

function Leg({ index, design }: { index: number; design: GoatDesign }) {
  const { limb } = design;
  const neutral = goatLeg(design.hips[index], [design.hooves[index], 0], 0, 0, index % 2 ? -1 : 1, limb);
  const w = limb.hoof;
  return <g data-goat-leg={index} fill={index < 2 ? "var(--goat-far)" : "var(--goat-light)"}>
    <path data-goat-fleece="" d={legOutline(neutral, limb)} />
    <path data-goat-hoof="" transform={move(neutral.footX, neutral.footY)}
      d={`M${-w + .5}-4Q0-4.7 ${w - .7}-3.7Q${w + .45}-2 ${w}-.9Q${w - .15} 0 ${w - 1.6} 0H.8Q.15-${design.hoofCleft ?? .7}-.55 0H${-w + 1.2}Q${-w} 0 ${-w} -1.4Z`}
      fill="var(--goat-hoof)" />
  </g>;
}

export function GoatArtwork({ concept }: { concept: GoatConcept }) {
  const design = goatDesigns[concept];
  return <>
    <ellipse data-goat-contact="" cy="1.4" rx="27" ry="4.1" fill="var(--goat-shadow)" opacity=".29" />
    <Leg index={0} design={design} /><Leg index={1} design={design} />
    <g data-goat-torso="">
      <path data-goat-tail="" d={design.tail} fill="var(--goat-side)" />
      <path d={design.body} fill="var(--goat-fur)" />
      <path d={design.flank} fill="var(--goat-side)" />
      <path d={design.chest} fill="var(--goat-light)" />
      <g data-goat-head="">
        <path d={design.ears[0]} fill="var(--goat-far)" />
        <path d={design.horns[0]} fill="var(--goat-horn)" />
        <path d={design.horns[1]} fill="var(--goat-deep)" />
        {design.chinTuft && <path d={design.chinTuft} fill="var(--goat-fur)" />}
        <path d={design.head} fill="var(--goat-light)" />
        {design.cheek && <path d={design.cheek} fill="var(--goat-fur)" />}
        <g data-goat-ear="">
          <path d={design.ears[1]} fill="var(--goat-fur)" />
          <path d={design.earInner} fill="var(--goat-ear)" />
        </g>
        <path d={design.muzzle} fill="var(--goat-muzzle)" />
        <path d={design.nose} fill="var(--goat-nose)" />
        <g data-goat-eye="" transform={move(...design.eye)}>
          <ellipse rx={design.eyeSize[0]} ry={design.eyeSize[1]} fill="var(--goat-deep)" />
          <circle cx=".67" cy="-.77" r=".77" fill="#fff1de" />
        </g>
      </g>
    </g>
    <Leg index={2} design={design} /><Leg index={3} design={design} />
  </>;
}

export const MountainGoat = memo(function MountainGoat({ traversal, animation, options, rim, originX, worldScale, reduced }:
  { traversal: Pick<VerticalTraversal, "getFrame" | "subscribe">; animation: GoatAnimation; options: GoatOptions; rim: (altitude: number) => number;
    originX: number; worldScale: number; reduced: boolean }) {
  const root = useRef<SVGGElement>(null);
  const design = goatDesigns[options.concept];
  const size = goatScale(options.scale);

  useLayoutEffect(() => {
    const goat = root.current!;
    const part = (attribute: string) => goat.querySelector<SVGElement>(`[data-goat-${attribute}]`)!;
    const torso = part("torso");
    const head = part("head");
    const tail = part("tail");
    const ear = part("ear");
    const eye = part("eye");
    const shadow = part("contact");
    const legs = Array.from(goat.querySelectorAll("[data-goat-leg]"), (node) => ([
      node.querySelector("[data-goat-fleece]")!, node.querySelector("[data-goat-hoof]")!,
    ]));
    const variation = options.concept === "pebble" ? 1 : options.concept === "mochi" ? 2 : 0;
    let motionAge = 0;
    let idleAge = 0;
    let previousPhase = "";
    let previousTransform = "";
    let revision = -1;
    let previewAllowed = true;
    let nextPoseAt = 0;
    let previousLocalX = 0;
    let departureOffset = 0;
    let previousFacing = 1;
    let departureFacing = 1;
    let visible = !goat.hasAttribute("hidden");

    const paint = (seconds: number) => {
      const { altitude, zone, goat: pose } = traversal.getFrame();
      const walkingIn = pose.phase === "climbing";
      const resting = pose.phase === "idle" || pose.phase === "settled";
      const worldY = traversalFocus + (altitude - pose.altitude) * worldScale;
      const shown = pose.phase !== "offscreen" && worldY > -35 && worldY < 1000 + goatSilhouetteHeight * size;
      if (pose.phase !== previousPhase) {
        if (pose.phase === "departure") {
          previewAllowed = false;
          departureOffset = previousLocalX;
          departureFacing = previousFacing;
        }
        if (resting) idleAge = 0;
        nextPoseAt = 0;
        previousPhase = pose.phase;
      }
      if (revision !== animation.revision) {
        revision = animation.revision;
        previewAllowed = resting;
        idleAge = 0;
        motionAge = 0;
        nextPoseAt = 0;
      }
      if (visible !== shown) {
        goat.toggleAttribute("hidden", !shown);
        visible = shown;
      }
      if (!shown) return;
      if (resting && !reduced) {
        idleAge += seconds;
        if (previewAllowed) motionAge += seconds;
      }
      const reviewing = resting && previewAllowed && !reduced;
      const preview = reviewing ? previewGoat(animation.clip, motionAge) : undefined;
      const direction = pose.phase === "departure" ? departureFacing
        : resting && previewAllowed && options.facing !== "auto" ? options.facing === "left" ? -1 : 1 : pose.facing;
      const facingUp = pose.ledge >= pose.origin ? 1 : -1;
      const previewDistance = animation.clip === "walk" || animation.clip === "climb" ? 38 : animation.clip === "leap" ? 27 : 0;
      const localX = preview ? direction > 0 ? preview.move : previewDistance - preview.move
        : resting ? 0 : departureOffset * (walkingIn ? 1 - soften(pose.progress) : 1);
      previousLocalX = localX;
      previousFacing = direction;
      const terrainSlope = pose.ledge > 1 ? -.14 : -.025;
      const worldX = originX + rim(pose.altitude) * worldScale + (pose.altitude > 1 ? 14 : 0);
      const ledgeRoute = walkingIn ? Math.sin(pose.progress * Math.PI) * 20 : 0;
      const transform = `${move(worldX + ledgeRoute + localX * size, worldY + localX * size * terrainSlope)} scale(${direction * size} ${size})`;
      if (previousTransform !== transform) {
        goat.setAttribute("transform", transform);
        previousTransform = transform;
      }
      // A departing goat holds its footing; pose updates resume on the local approach.
      if (!walkingIn && !resting && nextPoseAt > 0) return;
      if (resting && seconds > 0 && idleAge < nextPoseAt) return;
      nextPoseAt = idleAge + 1 / 30;

      const clip: GoatClip = walkingIn ? "climb" : preview?.clip ?? "idle";
      const strength = walkingIn ? soften(pose.progress * 9) * soften((1 - pose.progress) * 8) : preview?.weight ?? 0;
      const travel = walkingIn ? Math.abs(pose.altitude - pose.origin) * worldScale / size : preview?.move ?? 0;
      const progress = preview?.progress ?? pose.progress;
      const airborne = clip === "leap" ? Math.sin(Math.PI * Math.min(1, Math.max(0, (progress - .24) / .49))) : 0;
      const crouch = clip === "leap" && progress < .24 ? Math.sin(Math.PI * progress / .24) * 2.1 : 0;
      const grade = walkingIn ? 24 / (24 + Math.abs(rim(pose.altitude + 12) - rim(pose.altitude - 12))) : .65;
      const lean = clip === "climb" ? -(7 + 6 * grade) * strength * (walkingIn ? facingUp : 1)
        : clip === "settle" ? 4 * (1 - progress) * Math.cos(progress * Math.PI * 1.6) : -2 * strength;
      const expression = goatExpression(idleAge, clip !== "idle", resting && options.idleBehaviours, zone < 2, variation);
      const animated = !reduced && resting;
      const torsoY = (animated ? expression.breath : 0) + crouch - airborne * 9 + (clip === "settle" ? strength * 1.6 : 0);
      const floorSlope = walkingIn ? -.19 * grade * strength * facingUp : reviewing ? terrainSlope * direction : 0;
      torso.setAttribute("transform", `${move(0, torsoY)} ${rotate(lean, 0, -35)}`);
      head.setAttribute("transform", rotate(animated ? expression.head : 0, ...design.headPivot));
      tail.setAttribute("transform", rotate(animated ? expression.tail : 0, ...design.tailPivot));
      ear.setAttribute("transform", rotate(animated ? expression.ear : 0, ...design.earPivot));
      eye.setAttribute("transform", `${move(design.eye[0] + (animated ? expression.glance : 0), design.eye[1])} scale(1 ${fixed(animated ? expression.blink : 1)})`);
      shadow.setAttribute("opacity", fixed(.29 - airborne * .16));
      legs.forEach(([fleece, hoof], index) => {
        const [stride, lift] = clip === "walk" || clip === "climb" ? goatStep(index, travel, strength, clip === "climb") : [0, 0];
        const x = design.hooves[index] + stride + airborne * (index % 2 ? 4 : -3);
        const y = floorSlope * x + lift - airborne * (index % 2 ? 10 : 12);
        const leg = goatLeg(design.hips[index], [x, y], torsoY, lean, index % 2 ? -1 : 1, design.limb);
        fleece.setAttribute("d", legOutline(leg, design.limb));
        hoof.setAttribute("transform", `${move(leg.footX, leg.footY)} ${rotate(Math.atan(floorSlope) * 180 / Math.PI, 0, 0)}`);
      });
    };
    const stopPlacement = traversal.subscribe(({ goat }) => {
      if (reduced || goat.phase === "idle" || goat.phase !== previousPhase) paint(0);
    });
    const stopAnimation = animation.subscribe(paint);
    if (previousPhase === "") paint(0);
    return () => { stopPlacement(); stopAnimation(); };
  }, [animation, design, options, originX, reduced, rim, size, traversal, worldScale]);

  return <g ref={root} className="mountain-goat" data-traversal-goat="" data-goat-concept={options.concept} aria-hidden="true">
    <GoatArtwork concept={options.concept} />
  </g>;
});
