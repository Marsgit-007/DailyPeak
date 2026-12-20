"use client";

import { Eye, EyeOff, Layers3 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CinematicCamera, defaultAscent, type AscentOptions } from "../environment/cinematic-camera";
import { CompletionCinematic, defaultCompletion, type CompletionOptions, type CompletionPhase } from "../environment/completion-cinematic";
import { LightingClock } from "../environment/clock";
import { defaultEnvironment, environmentalJourneys, journeyProgress, type EnvironmentId, type EnvironmentJourney } from "../environment/environment-journeys";
import { journeys, type JourneyId } from "../environment/journeys";
import { Landscape } from "../environment/landscape";
import { defaultMountain, generateMountain, type MountainSpec } from "../environment/main-mountain";
import { defaultMountainGuides } from "../environment/main-mountain-renderer";
import { defaultCamera } from "../environment/mountain-camera";
import { palettes, type PaletteId } from "../environment/palettes";
import { usePlayback } from "../environment/playback";
import { defaults, type LightingMode, type Settings } from "../environment/settings";
import { defaultReveal, revealPresets, type RevealOptions, type RevealPresetId } from "../environment/summit-reveal";
import { defaultWeather, WeatherRuntime, type WeatherOptions, type WeatherPreset, type WeatherTest } from "../environment/weather";
import { Controls } from "./controls";
import { RevealPresentation } from "./summit-reveal-controls";
import { defaultKinetic, type KineticOptions } from "../environment/kinetic-ascent";
import { KineticOverlay } from "./kinetic-controls";
import { defaultTraversal, traversalWorld, VerticalTraversal, type TraversalOptions } from "../environment/vertical-traversal";
import { defaultGoat, GoatAnimation, goatScale, goatSilhouetteHeight, type GoatOptions } from "../environment/goat-motion";
import { makeTraversalTerrain } from "../environment/vertical-terrain";
import { useTraversalPreparation } from "../environment/traversal-preparation";
import { TraversalOverlay, TraversalPerformance } from "./vertical-traversal-controls";

export function AtmosphereLab() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [mountain, setMountain] = useState<MountainSpec>(defaultMountain);
  const world = useMemo(() => generateMountain(mountain), [mountain]);
  const [mountainVisible, setMountainVisible] = useState(true);
  const [mountainCamera, setMountainCamera] = useState(defaultCamera);
  const [cinematic] = useState(() => new CinematicCamera(true));
  const [ascent, setAscent] = useState(defaultAscent);
  const [reveal, setReveal] = useState(defaultReveal);
  const [kinetic, setKinetic] = useState(defaultKinetic);
  const [traversal] = useState(() => new VerticalTraversal());
  const [completion] = useState(() => new CompletionCinematic());
  const [completionOptions, setCompletionOptions] = useState(defaultCompletion);
  const { phase: completionPhase } = useSyncExternalStore(completion.subscribeStatus, completion.getStatus, completion.getStatus);
  const completing = completionPhase !== "idle";
  const [traversalActive, setTraversalActive] = useState(false);
  const [traversalOptions, setTraversalOptions] = useState(defaultTraversal);
  const [goat, setGoat] = useState(defaultGoat);
  const [goatAnimation] = useState(() => new GoatAnimation());
  const [completionGoatAnimation] = useState(() => new GoatAnimation());
  const completionGoat = useMemo<GoatOptions>(() => ({ ...goat, concept: "snowball-refined" }), [goat]);
  const [reviewCamera, setReviewCamera] = useState(false);
  const [mountainGuides, setMountainGuides] = useState(defaultMountainGuides);
  const [environmentId, setEnvironmentId] = useState<EnvironmentId>(defaultEnvironment);
  const [journeyId, setJourneyId] = useState<JourneyId | null>(null);
  const [mode, setMode] = useState<LightingMode>("automatic");
  const [clock] = useState(() => new LightingClock(environmentalJourneys[defaultEnvironment].lighting.start));
  const [weatherOptions, setWeatherOptions] = useState(defaultWeather);
  const [weather] = useState(() => new WeatherRuntime(defaultWeather, environmentalJourneys[defaultEnvironment].weather));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [preview, setPreview] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const cueWeather = useRef(false);
  const palette = palettes[settings.palette];
  const seed = settings.seed || defaults.seed;
  const traversalTerrain = useMemo(() => makeTraversalTerrain(seed), [seed]);
  const completionWorld = useMemo(() => completing ? generateMountain({ ...mountain, seed }) : undefined,
    [completing, mountain, seed]);
  const completionTraversal = useMemo<TraversalOptions>(() => ({
    ...traversalOptions, scrollPreset: "Extreme", goat: true,
  }), [traversalOptions]);
  useTraversalPreparation(traversalTerrain, completing ? completion.traversal : traversal, cinematic, traversalActive || completing,
    traversalOptions.recallStart, traversalOptions.gain, traversalOptions.scroll);
  const environment: EnvironmentJourney = environmentalJourneys[environmentId];
  const journey = journeyId ? journeys[journeyId] : environment.lighting;
  const automatic = mode === "automatic";
  const stop = useCallback(() => setPlaying(false), []);
  const advanceWeather = useCallback((seconds: number, observed: number) => {
    if (completing) {
      completion.advance(seconds, completionOptions, completionTraversal, goatSilhouetteHeight * goatScale(goat.scale),
        reducedMotion || completionOptions.reduced);
      if (!reducedMotion && !completionOptions.reduced && !completion.getStatus().paused) completionGoatAnimation.advance(seconds);
    } else if (traversalActive) {
      traversal.advance(seconds, traversalOptions, reducedMotion, goatSilhouetteHeight * goatScale(goat.scale));
      if (!reducedMotion) goatAnimation.advance(seconds);
    }
    weather.advance(seconds, journeyProgress(clock.getFrame().hour, journey), observed);
  }, [weather, clock, journey, traversalActive, traversal, traversalOptions, reducedMotion, goat.scale, goatAnimation,
    completing, completion, completionOptions, completionTraversal, completionGoatAnimation]);
  const animateAmbience = !reducedMotion && (weatherOptions.automatic || weatherOptions.duration > 0
    || Object.values(weatherOptions.effects).some(Boolean));
  usePlayback(clock, journey, playing && automatic, speed, loop, stop,
    animateAmbience || traversalActive || (completing && !(completionPhase === "final" && (reducedMotion || completionOptions.reduced))),
    advanceWeather, weather.suspend);

  useLayoutEffect(() => {
    cinematic.configure(ascent, reducedMotion, reveal, kinetic);
  }, [cinematic, ascent, reducedMotion, reveal, kinetic]);
  useLayoutEffect(() => cinematic.syncKineticWorld(world), [cinematic, world]);

  useEffect(() => {
    document.addEventListener("visibilitychange", cinematic.visibilityChanged);
    return () => {
      document.removeEventListener("visibilitychange", cinematic.visibilityChanged);
      cinematic.pause();
    };
  }, [cinematic]);

  function enableAscent() {
    completion.reset();
    setTraversalActive(false);
    if (!reviewCamera) return;
    cinematic.adopt(mountainCamera);
    setReviewCamera(false);
  }

  function activateTraversal(value: boolean) {
    completion.reset();
    if (value) cinematic.pause();
    setTraversalActive(value);
  }

  function showGoat() {
    activateTraversal(true);
    setTraversalOptions((current) => current.goat ? current : { ...current, goat: true });
  }

  function updateAscent<K extends keyof AscentOptions>(key: K, value: AscentOptions[K]) {
    setAscent((current) => ({ ...current, [key]: value }));
  }

  function updateReveal<K extends keyof RevealOptions>(key: K, value: RevealOptions[K]) {
    setReveal((current) => ({ ...current, [key]: value }));
  }

  function chooseRevealPreset(id: RevealPresetId) {
    const preset = revealPresets[id];
    setPlaying(false);
    setMode("automatic");
    setJourneyId("fullDay");
    setSettings((current) => ({ ...current, palette: preset.palette }));
    clock.seek(preset.hour);
    setWeatherOptions((current) => ({
      ...current, automatic: false, preset: preset.weather, overrides: "overrides" in preset ? preset.overrides : {},
      effects: { ...current.effects, clouds: true, fog: true, rain: true, snow: true },
      fogLayers: { ...current.fogLayers, nearEnabled: true, near: null, foreground: null },
    }));
    setReveal((current) => ({ ...current, intensity: preset.bank }));
  }

  function playCompletion() {
    cinematic.pause();
    completion.play(completionOptions.destination, reducedMotion || completionOptions.reduced);
  }

  function inspectCompletion(phase: CompletionPhase) {
    cinematic.pause();
    if ((reducedMotion || completionOptions.reduced) && phase !== "final") completion.skip(completionOptions.destination);
    else completion.inspect(phase, completionOptions.destination);
  }

  function skipCompletion() {
    cinematic.pause();
    completion.skip(completionOptions.destination);
  }

  useLayoutEffect(() => {
    const mobile = window.matchMedia("(max-width: 760px)");
    const deviceTier = () => {
      weather.setDeviceTier(mobile.matches || (navigator.hardwareConcurrency || 8) < 6 ? "balanced" : "high");
      weather.advance(0, weather.getFrame().progress);
    };
    deviceTier();
    mobile.addEventListener("change", deviceTier);
    return () => mobile.removeEventListener("change", deviceTier);
  }, [weather]);

  useLayoutEffect(() => {
    const progress = journeyProgress(clock.getFrame().hour, journey);
    weather.configure(weatherOptions, environment.weather, progress, reducedMotion);
    if (cueWeather.current) {
      weather.restart(progress);
      cueWeather.current = false;
    }
  }, [weather, weatherOptions, environment, journey, clock, reducedMotion]);

  useLayoutEffect(() => clock.subscribe(({ hour }, animated) => {
    if (!animated) weather.advance(0, journeyProgress(hour, journey));
  }), [clock, weather, journey]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);
    setPlaying(!media.matches);
    const onChange = () => {
      setReducedMotion(media.matches);
      if (media.matches) setPlaying(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function changeMode(next: LightingMode) {
    if (mode === next) return;
    setPlaying(false);
    setMode(next);
  }

  function selectJourney(id: JourneyId | null) {
    setPlaying(false);
    setJourneyId(id);
    clock.restart((id ? journeys[id] : environment.lighting).start);
  }

  function selectEnvironment(id: EnvironmentId) {
    cueWeather.current = true;
    setPlaying(false);
    setMode("automatic");
    setJourneyId(null);
    setEnvironmentId(id);
    setWeatherOptions((current) => ({ ...current, automatic: true, overrides: {} }));
    clock.restart(environmentalJourneys[id].lighting.start);
  }

  function selectPreset(preset: WeatherPreset) {
    setWeatherOptions((current) => ({ ...current, preset, automatic: false, overrides: {} }));
  }

  function updateWeather<K extends keyof WeatherOptions>(key: K, value: WeatherOptions[K]) {
    setWeatherOptions((current) => ({ ...current, [key]: value }));
  }

  function runWeatherTest(test: WeatherTest) {
    if (test === "wildlife" || test === "gust" || test === "fogBank" || test === "passCloud" || test === "emerge") {
      const fog = test === "fogBank" || test === "passCloud" || test === "emerge";
      setWeatherOptions((current) => ({
        ...current, intensity: current.intensity || 50,
        effects: { ...current.effects, ...(test === "wildlife" ? { wildlife: true } : test === "gust" ? { vegetation: true, foreground: true } : {}) },
        fogLayers: fog ? { ...current.fogLayers, nearEnabled: true, near: 0,
          foreground: test === "emerge" ? 45 : current.fogLayers.foreground } : current.fogLayers,
      }));
      weather.trigger(test);
      return;
    }
    weather.clearEvent(false);
    weather.settle();
    const overrides = { cover: 0, fog: 0, rain: 0, snow: 0, leaves: 0, wildlife: 0 };
    if (test === "rain") Object.assign(overrides, { rain: 100, cover: 42 });
    if (test === "snow") Object.assign(overrides, { snow: 100, cover: 24 });
    if (test === "leaves") overrides.leaves = 100;
    if (test === "valley") overrides.fog = 100;
    if (test === "clouds") overrides.cover = 100;
    setWeatherOptions((current) => ({
      ...current, automatic: false, preset: "clear", duration: 0, overrides,
      intensity: test === "clear" ? 0 : current.intensity || 50,
      fogLayers: { ...current.fogLayers, foreground: 0, near: 0 },
      effects: { ...current.effects, rain: true, snow: true, leaves: true, fog: true, clouds: true },
    }));
  }

  function restart() {
    clock.restart(journey.start);
    weather.restart(0);
  }

  function togglePlaying() {
    if (!playing && !loop && clock.getFrame().hour >= journey.end) restart();
    setPlaying(!playing);
  }

  function seek(hour: number) {
    setPlaying(false);
    clock.seek(hour);
  }

  function reset() {
    completion.reset();
    setCompletionOptions(defaultCompletion);
    cueWeather.current = weatherOptions !== defaultWeather || environmentId !== defaultEnvironment || journeyId !== null;
    setSettings(defaults);
    setMountain(defaultMountain);
    setMountainVisible(true);
    setMountainCamera(defaultCamera);
    setReviewCamera(false);
    setAscent(defaultAscent);
    setReveal(defaultReveal);
    setKinetic(defaultKinetic);
    setTraversalActive(false);
    setTraversalOptions(defaultTraversal);
    setGoat(defaultGoat);
    goatAnimation.play("idle");
    traversal.jump(0);
    cinematic.view(0, true);
    setMountainGuides(defaultMountainGuides);
    setJourneyId(null);
    setEnvironmentId(defaultEnvironment);
    setMode("automatic");
    setSpeed(1);
    setLoop(false);
    setWeatherOptions(defaultWeather);
    clock.restart(environmentalJourneys[defaultEnvironment].lighting.start);
    if (!cueWeather.current) weather.restart(0);
    setPlaying(!reducedMotion);
  }

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function selectPalette(palette: PaletteId) {
    setSettings((current) => current.palette === palette
      ? current
      : { ...current, palette, sky: automatic ? current.sky : null });
  }

  function setSkyStop(index: number, value: string) {
    setSettings((current) => {
      const colors = current.sky ?? palettes[current.palette].sky;
      const next: [string, string, string] = [...colors];
      next[index] = value;
      return { ...current, sky: next };
    });
  }

  function regenerate() {
    const [random] = crypto.getRandomValues(new Uint32Array(1));
    const next = (random % 100000).toString().padStart(5, "0");
    update("seed", next === seed ? `${next}-1` : next);
  }

  function regenerateMountain() {
    const next = crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
    setMountain((current) => ({ ...current, seed: next === current.seed ? `${next}-1` : next }));
  }

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]"))) return;
      if (event.key.toLowerCase() === "v" || (preview && event.key === "Escape")) {
        event.preventDefault();
        setPreview(!preview);
        toggle.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [preview]);

  return (
    <main className={`lab${preview ? " is-preview" : ""}${!automatic && settings.sky ? " custom-sky" : ""}`}>
      <Landscape settings={settings.seed ? settings : { ...settings, seed }} palette={palette}
        clock={clock} mode={mode} journey={journey} reducedMotion={reducedMotion} weather={weather}
        weatherOptions={weatherOptions} moonWildlife={environment.moonWildlife ?? false}
        world={completionWorld ?? world} archetype={mountain.archetype} mountainVisible={mountainVisible} camera={mountainCamera}
        cinematic={cinematic} ascent={ascent} reveal={reveal} kinetic={kinetic} reviewCamera={reviewCamera} guides={mountainGuides} preview={preview}
        traversal={completing ? completion.traversal : traversalActive ? traversal : undefined}
        traversalOptions={completing ? completionTraversal : traversalOptions} traversalTerrain={traversalTerrain}
        goat={completing ? completionGoat : goat} goatAnimation={completing ? completionGoatAnimation : goatAnimation}
        completion={completing ? completion : undefined} completionOptions={completionOptions}
        completionSource={completionPhase === "ascent" || completionPhase === "cloud"} />
      <RevealPresentation controller={cinematic} enabled={!completing && !traversalActive && !reviewCamera && mountainVisible} showResults={reveal.results} />
      <KineticOverlay controller={cinematic} world={world} options={kinetic} enabled={!completing && !traversalActive && !reviewCamera && mountainVisible} />
      {completing && completionPhase !== "final" && <button type="button" className="reveal-skip" data-lab-ui
        onClick={skipCompletion}>Skip completion cinematic</button>}
      {!completing && traversalActive && <TraversalOverlay traversal={traversal} indicator={traversalOptions.indicator} />}
      {!completing && traversalActive && !preview && traversalOptions.diagnostics &&
        <TraversalPerformance traversal={traversal} weather={weather} terrain={traversalTerrain} />}
      {!preview && <header className="masthead" data-lab-ui>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 28 28" fill="none"><path d="M4 20.5 13.8 7l5.1 7.2 2.6-3.5 4.2 9.8H4Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" /><path d="m10.7 11.4 3.1 3.3 2.8-3.3" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></svg>
          </span>
          <span>DailyPeak<span className="sr-only"> — </span></span>
          <span className="brand-divider" aria-hidden="true" />
          <h1>Atmosphere Lab</h1>
        </div>
      </header>}
      <button ref={toggle} type="button" data-lab-ui className="preview-button" aria-keyshortcuts="V Escape"
        title={preview ? "Show controls (V or Escape)" : "Hide controls (V)"}
        aria-expanded={!preview} aria-controls="environment-controls" onClick={() => setPreview(!preview)}>
        {preview ? <Eye size={17} /> : <EyeOff size={17} />}
        {preview ? "Show controls" : "Hide controls"}
      </button>
      {!preview && <>
        <div className="scene-caption">
          <p className="eyebrow"><span /> {automatic ? journeyId ? "Lighting journey" : "Environmental journey" : settings.sky ? "Custom atmosphere" : "Palette preview"}</p>
          <h2>{automatic ? journey.name : palette.name}</h2>
          <p className="scene-description">{automatic ? journey.description : palette.description}</p>
        </div>
        <div className="scene-meta" aria-label="Current terrain">
          <span className="scene-meta-seed">Seed <strong>{seed}</strong></span><span className="meta-divider" />
          <span><Layers3 size={14} /> {settings.layers} layers</span>
        </div>
      </>}
      <Controls settings={settings} hidden={preview} update={update} selectPalette={selectPalette}
        setSkyStop={setSkyStop} regenerate={regenerate} reset={reset} mountain={{
          spec: mountain, camera: mountainCamera, visible: mountainVisible, guides: mountainGuides,
          update: (change) => setMountain((current) => ({ ...current, ...change })),
          aim: (change) => {
            completion.reset();
            setTraversalActive(false);
            cinematic.pause();
            setReviewCamera(true);
            setMountainCamera((current) => ({ ...current, ...change }));
          },
          guide: (key, value) => setMountainGuides((current) => ({ ...current, [key]: value })),
          show: setMountainVisible, regenerate: regenerateMountain,
        }} cinematic={{ controller: cinematic, world, options: ascent, mediaReduced: reducedMotion, enable: enableAscent, update: updateAscent }}
        completion={{ controller: completion, options: completionOptions, variant: mountain.archetype, reduced: reducedMotion,
          play: playCompletion, inspect: inspectCompletion, skip: skipCompletion,
          clean: () => { if (!completing) playCompletion(); setPreview(true); },
          choosePreset: (id) => {
            chooseRevealPreset(id);
            setCompletionOptions((current) => ({ ...current, density: revealPresets[id].bank }));
          },
          chooseVariant: (archetype) => setMountain((current) => ({ ...current, archetype })),
          update: <K extends keyof CompletionOptions,>(key: K, value: CompletionOptions[K]) =>
            setCompletionOptions((current) => ({ ...current, [key]: value })) }}
        reveal={{ controller: cinematic, options: reveal, mediaReduced: reducedMotion || ascent.reduced,
          enable: () => { enableAscent(); setMountainVisible(true); }, choosePreset: chooseRevealPreset, update: updateReveal }}
        kinetic={{ controller: cinematic, world, options: kinetic, hidden: preview,
          enable: () => { enableAscent(); setMountainVisible(true); }, clean: () => setPreview(true),
          scaleWorld: (worldScale) => setMountain((current) => ({ ...current, worldScale })),
          update: <K extends keyof KineticOptions,>(key: K, value: KineticOptions[K]) =>
            setKinetic((current) => ({ ...current, [key]: value })) }}
        traversal={{ active: traversalActive, hidden: preview, traversal, options: traversalOptions,
          activate: activateTraversal, clean: () => { activateTraversal(true); setPreview(true); },
          update: <K extends keyof TraversalOptions,>(key: K, value: TraversalOptions[K]) =>
            setTraversalOptions((current) => ({ ...current, [key]: value })) }}
        goat={{
          options: goat,
          update: (key, value) => { showGoat(); setGoat((current) => ({ ...current, [key]: value })); },
          play: (clip) => { showGoat(); goatAnimation.play(clip); },
          visit: (altitude) => { showGoat(); traversal.jump(altitude); goatAnimation.play("idle"); },
          light: (hour) => { showGoat(); changeMode("automatic"); seek(hour); },
          playTraversal: () => {
            showGoat();
            goatAnimation.play("idle");
            const distance = 650;
            const start = Math.min(traversal.getFrame().altitude, traversalWorld.maximum - distance);
            traversal.run(start, [{ delta: distance }]);
          },
          clean: () => { showGoat(); setPreview(true); },
        }}
        timeline={{
          mode, journeyId, journey, clock, speed, loop, playing,
          setMode: changeMode, setJourney: selectJourney, setHour: seek,
          togglePlaying, restart, setSpeed, setLoop,
        }} weather={{ environmentId, options: weatherOptions, weather, selectEnvironment, selectPreset, update: updateWeather,
          runTest: runWeatherTest, reduced: reducedMotion, clockPlaying: playing && automatic,
          ambienceRunning: animateAmbience, lightingMode: mode }} />
    </main>
  );
}
