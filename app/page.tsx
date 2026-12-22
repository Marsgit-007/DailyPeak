import { connection } from "next/server";
import { OfficialDailyEntry, type OfficialMountainPayload } from "../components/official-daily-entry";
import { baseCampMountain } from "../game/base-camp-content";
import { publishedEdition, publicationWindow, releasedVersions } from "../game/published-content";

export default async function Page() {
  await connection();
  const now = new Date();
  const { today, previousDay } = publicationWindow(now);
  const payloadFor = (date: string): OfficialMountainPayload[] => {
    const current = publishedEdition(date, now);
    return releasedVersions(date, now)
      .map((version) => {
        const mountain = publishedEdition(date, now, version);
        return mountain ? { mountain, current: mountain.version === current?.version } : null;
      })
      .filter((entry): entry is OfficialMountainPayload => entry !== null);
  };
  return <OfficialDailyEntry
    today={payloadFor(today)}
    yesterday={payloadFor(previousDay)}
    legacyToday={baseCampMountain(new Date(`${today}T00:00:00.000Z`))}
    legacyYesterday={baseCampMountain(new Date(`${previousDay}T00:00:00.000Z`))}
    serverNow={now.toISOString()}
  />;
}
