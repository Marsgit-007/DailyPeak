import { notFound } from "next/navigation";
import { BaseCampGame } from "../../../components/base-camp-game";
import { DailyFixtureGame } from "../../../components/daily-game";
import { baseCampMountain } from "../../../game/base-camp-content";
import { puzzleDate } from "../../../game/daily";
import { fixtureMountain } from "../../../game/fixture";

export const metadata = { title: "Gameplay Fixture · DailyPeak" };

export default async function FixturePage({ searchParams }: { searchParams: Promise<{ date?: string | string[]; mode?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { date, mode } = await searchParams;
  const day = typeof date === "string" ? puzzleDate(date) ?? new Date() : new Date();
  const mountain = fixtureMountain(day);
  const impossible = mode === "impossible";
  return <>
    {impossible ? <BaseCampGame key={mountain.id} mountain={baseCampMountain(day, "fixture")} />
      : <DailyFixtureGame key={mountain.id} mountain={mountain} />}
    <details className="fixture-tools">
      <summary>Fixture</summary>
      <form className="daily-date" action="/dev/gameplay">
      <label htmlFor="fixture-date">Fixture date</label>
      <input id="fixture-date" type="date" name="date" defaultValue={mountain.date} required />
      {impossible && <input type="hidden" name="mode" value="impossible" />}
      <button type="submit">Load</button>
    </form>
    </details>
  </>;
}
