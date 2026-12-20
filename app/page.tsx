import { connection } from "next/server";
import { BaseCampEntry } from "../components/base-camp-game";
import { baseCampMountain } from "../game/base-camp-content";

export default async function Page() {
  await connection();
  const today = new Date();
  return <BaseCampEntry today={baseCampMountain(today)} yesterday={baseCampMountain(new Date(today.getTime() - 86_400_000))} />;
}
