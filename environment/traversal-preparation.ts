"use client";

import { useEffect } from "react";
import type { CinematicCamera } from "./cinematic-camera";
import { sectionIndex, sectionMetres, terrainCacheLimit, traversalWindow, type TraversalTerrain } from "./vertical-terrain";
import { traversalScale, traversalWorld, type VerticalTraversal } from "./vertical-traversal";

export function traversalPreparationPlan(altitude: number, recallStart: number, gain: number, scale: number,
  priorityAltitudes: readonly number[] = []) {
  const plan = new Set<number>();
  const add = (first: number, last: number) => {
    for (let index = first; index <= last && plan.size < terrainCacheLimit; index++) plan.add(index);
  };
  const foreground = traversalWindow(altitude, scale);
  const middle = traversalWindow(altitude * .73, scale * .62);
  add(foreground.first, foreground.last + 1);
  add(middle.first, middle.last + 1);
  for (const target of priorityAltitudes) {
    const nearby = traversalWindow(target, scale);
    const distant = traversalWindow(target * .73, scale * .62);
    add(nearby.first, nearby.last + 1);
    add(distant.first, distant.last + 1);
  }

  // Coalesce the two planes; both consume the same deterministic paths.
  const start = traversalWindow(recallStart * .73, scale * .62).first;
  const target = Math.min(traversalWorld.maximum, recallStart + 10 * gain);
  add(start, traversalWindow(target, scale).last + 1);
  if (altitude > target - sectionMetres) {
    add(foreground.last + 2, traversalWindow(Math.min(traversalWorld.maximum, altitude + 1600), scale).last + 1);
  }
  return [...plan];
}

export function useTraversalPreparation(terrain: TraversalTerrain, traversal: VerticalTraversal, cinematic: CinematicCamera,
  active: boolean, recallStart: number, gain: number, scroll: number, priorityAltitudes?: readonly number[]) {
  useEffect(() => {
    let pending: number | undefined;
    let plan: number[] = [];
    let plannedFrom = -1;
    let cursor = 0;
    const idle = typeof window.requestIdleCallback === "function";
    function cancel() {
      if (pending === undefined) return;
      if (idle) window.cancelIdleCallback(pending);
      else window.clearTimeout(pending);
      pending = undefined;
    }
    function canPrepare() {
      if (document.hidden || cinematic.getStatus().playing) return false;
      const { running, goat } = traversal.getFrame();
      return !active || (!running && (goat.phase === "idle" || goat.phase === "settled"));
    }
    function prepare(deadline?: IdleDeadline) {
      pending = undefined;
      if (!canPrepare()) return;
      const end = performance.now() + 2;
      const limit = deadline?.didTimeout || !idle ? 1 : 4;
      let count = 0;
      while (cursor < plan.length && count < limit && performance.now() < end) {
        if (deadline && !deadline.didTimeout && deadline.timeRemaining() < .75) break;
        const next = plan[cursor++];
        if (terrain.has(next)) continue;
        terrain.prepare(next);
        count++;
      }
      schedule();
    }
    function schedule() {
      if (pending !== undefined || cursor >= plan.length) return;
      pending = idle ? window.requestIdleCallback(prepare, { timeout: 180 }) : window.setTimeout(prepare, 24);
    }
    function sync() {
      if (!canPrepare()) { cancel(); return; }
      const altitude = active ? traversal.getFrame().altitude : 0;
      const from = sectionIndex(altitude);
      if (from !== plannedFrom) {
        plannedFrom = from;
        plan = traversalPreparationPlan(altitude, recallStart, gain, traversalScale(scroll), priorityAltitudes);
        cursor = 0;
      }
      schedule();
    }
    const stopTraversal = traversal.subscribe(sync);
    const stopCinematic = cinematic.subscribe(sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancel();
      stopTraversal();
      stopCinematic();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [active, cinematic, gain, recallStart, scroll, terrain, traversal, priorityAltitudes]);
}
