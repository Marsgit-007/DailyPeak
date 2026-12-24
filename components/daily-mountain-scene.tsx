"use client";

import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CinematicCamera, defaultAscent } from "../environment/cinematic-camera";
import { LightingClock } from "../environment/clock";
import { CompletionCinematic, defaultCompletion } from "../environment/completion-cinematic";
import { journeyProgress } from "../environment/environment-journeys";
import { defaultGoat, GoatAnimation, goatScale, goatSilhouetteHeight } from "../environment/goat-motion";
import { defaultKinetic } from "../environment/kinetic-ascent";
import { Landscape } from "../environment/landscape";
import { defaultMountain, generateMountain } from "../environment/main-mountain";
import { defaultMountainGuides } from "../environment/main-mountain-renderer";
import { defaultCamera } from "../environment/mountain-camera";
import { OpeningCamera } from "../environment/opening";
import { expeditionJourney } from "../environment/expedition-light";
import { palettes } from "../environment/palettes";
import { usePlayback } from "../environment/playback";
import { defaults } from "../environment/settings";
import { defaultReveal } from "../environment/summit-reveal";
import { useTraversalPreparation } from "../environment/traversal-preparation";
import { makeTraversalTerrain } from "../environment/vertical-terrain";
import { defaultTraversal, VerticalTraversal } from "../environment/vertical-traversal";
import { defaultWeather, WeatherRuntime } from "../environment/weather";
import type { DailyIdentity } from "../game/daily";
import type { VisualRequest } from "../game/run";
import { TraversalOverlay } from "./vertical-traversal-controls";

const motionQuery = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (notify: () => void) => {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const noMotion = () => window.matchMedia(motionQuery).matches;
const noop = () => {};
const height = goatSilhouetteHeight * goatScale(defaultGoat.scale);

export const DailyMountainScene = memo(function DailyMountainScene({ daily, altitude, request, succeeded, skip, onDone, prepareDestinations, entry, onArrival }:
  { daily: DailyIdentity; altitude: number; request?: VisualRequest; succeeded: boolean; skip?: string;
    onDone: (id: string) => void; prepareDestinations?: readonly number[]; entry?: boolean; onArrival?: () => void }) {
  const environment = expeditionJourney(daily);
  const [opening] = useState(() => new OpeningCamera());
  const [clock] = useState(() => new LightingClock(environment.lighting.start));
  const [weather] = useState(() => new WeatherRuntime(defaultWeather, environment.weather));
  const [traversal] = useState(() => new VerticalTraversal());
  const [completion] = useState(() => new CompletionCinematic());
  const [camera] = useState(() => new CinematicCamera(true));
  const [goat] = useState(() => new GoatAnimation());
  const [revealGoat] = useState(() => new GoatAnimation());
  const reduced = useSyncExternalStore(subscribeMotion, noMotion, () => false);
  const settings = useMemo(() => ({ ...defaults, seed: daily.seed, simultaneous: false, moonPhase: 47, moonlight: 100, glow: 100, height: 65 }), [daily.seed]);
  const terrain = useMemo(() => makeTraversalTerrain(daily.seed), [daily.seed]);
  const world = useMemo(() => generateMountain({ ...defaultMountain, seed: daily.seed, treatment: "sculpted", snowline: 66, snow: 82 }), [daily.seed]);
  const applied = useRef<string | undefined>(undefined);
  const sent = useRef<string | undefined>(undefined);
  const wasRevealing = useRef(false);
  const revealing = request?.kind === "reveal" || succeeded;
  const { phase } = useSyncExternalStore(completion.subscribeStatus, completion.getStatus, completion.getStatus);

  useTraversalPreparation(terrain, traversal, camera, true, defaultTraversal.recallStart, defaultTraversal.gain,
    defaultTraversal.scroll, prepareDestinations);

  useLayoutEffect(() => {
    const mobile = window.matchMedia("(max-width: 760px)");
    const quality = () => weather.setDeviceTier(mobile.matches || (navigator.hardwareConcurrency || 8) < 6 ? "balanced" : "high");
    quality();
    mobile.addEventListener("change", quality);
    return () => mobile.removeEventListener("change", quality);
  }, [weather]);
  useLayoutEffect(() => {
    weather.configure(defaultWeather, environment.weather, journeyProgress(clock.getFrame().hour, environment.lighting), reduced);
  }, [clock, environment, reduced, weather]);

  useLayoutEffect(() => {
    if (request && applied.current !== request.id) {
      applied.current = request.id;
      sent.current = undefined;
      if (request.kind === "reveal") completion.play(Math.max(altitude, defaultCompletion.destination), reduced, request.from);
      else if (reduced) traversal.jump(request.to);
      else traversal.run(request.from, request.steps);
    } else if (!request) {
      if (succeeded && completion.getStatus().phase !== "final")
        completion.skip(Math.max(altitude, defaultCompletion.destination));
      if (traversal.getFrame().altitude !== altitude) traversal.jump(altitude);
    }
    if (!revealing && wasRevealing.current) completion.reset();
    wasRevealing.current = revealing;
  }, [altitude, completion, reduced, request, revealing, succeeded, traversal]);

  const finish = useCallback((id: string) => {
    if (sent.current === id) return;
    sent.current = id;
    onDone(id);
  }, [onDone]);

  useLayoutEffect(() => {
    if (!request || (!reduced && skip !== request.id)) return;
    if (request.kind === "reveal") completion.skip();
    else traversal.jump(request.to);
    finish(request.id);
  }, [completion, finish, reduced, request, skip, traversal]);

  useLayoutEffect(() => {
    if (!onArrival) opening.reset();
    else if (reduced) onArrival();
  }, [onArrival, opening, reduced]);

  const advance = useCallback((seconds: number, observed: number) => {
    if (onArrival && opening.advance(seconds)) onArrival();
    if (revealing) {
      completion.advance(seconds, defaultCompletion, defaultTraversal, height, reduced);
      if (!reduced) revealGoat.advance(seconds);
      if (request && completion.getStatus().phase === "final") finish(request.id);
    } else {
      traversal.advance(seconds, defaultTraversal, reduced, height);
      if (!entry && !reduced && traversal.getFrame().goat.phase !== "offscreen") goat.advance(seconds);
      const frame = traversal.getFrame();
      if (request && !frame.running && frame.altitude === request.to &&
        (frame.goat.phase === "settled" || frame.goat.phase === "idle")) finish(request.id);
    }
    weather.advance(seconds, journeyProgress(clock.getFrame().hour, environment.lighting), observed);
  }, [clock, completion, entry, onArrival, opening, environment, finish, goat, reduced, request, revealGoat, revealing, traversal, weather]);
  usePlayback(clock, environment.lighting, !reduced, .12, false, noop, !reduced || Boolean(request), advance, weather.suspend);

  return <>
    <Landscape expedition opening={entry ? opening : undefined} settings={settings} palette={palettes[defaults.palette]} clock={clock} mode="automatic"
      journey={environment.lighting} reducedMotion={reduced} weather={weather} weatherOptions={defaultWeather}
      moonWildlife={false} world={world} archetype={defaultMountain.archetype} mountainVisible
      camera={entry ? { ...defaultCamera, framing: "full", zoom: 88, vertical: 5 } : defaultCamera} cinematic={camera} ascent={defaultAscent} reveal={defaultReveal} kinetic={defaultKinetic}
      reviewCamera={Boolean(entry)} guides={defaultMountainGuides} preview traversal={entry && !onArrival ? undefined : revealing ? completion.traversal : traversal}
      traversalOptions={defaultTraversal} traversalTerrain={terrain} goat={defaultGoat} goatAnimation={revealing ? revealGoat : goat}
      completion={revealing ? completion : undefined} completionOptions={defaultCompletion}
      completionSource={phase === "ascent" || phase === "cloud"} />
    {!revealing && !entry && <TraversalOverlay traversal={traversal} indicator />}
  </>;
});
