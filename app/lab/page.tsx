import { notFound } from "next/navigation";
import { AtmosphereLab } from "../../components/atmosphere-lab";

export const metadata = { title: "Atmosphere Lab · DailyPeak" };

export default function LabPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <AtmosphereLab />;
}
