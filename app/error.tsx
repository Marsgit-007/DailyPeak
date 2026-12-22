"use client";

import { ScenePanel } from "../components/daily-shell";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ScenePanel stage="impossible" title="Today’s Mountain is resting">
    <p>Today’s expedition is temporarily unavailable. Please check back soon.</p>
    <button className="daily-primary" type="button" onClick={() => reset()}>Retry</button>
  </ScenePanel>;
}
