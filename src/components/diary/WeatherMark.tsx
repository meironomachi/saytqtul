import { Sun, Cloud, CloudRain, Snowflake, Wind } from "lucide-react";
import { WEATHER, type Weather } from "@/lib/diary";

const icons = { sunny: Sun, cloudy: Cloud, rainy: CloudRain, snowy: Snowflake, windy: Wind };

export function WeatherMark({ value }: { value: Weather | null }) {
  const item = WEATHER.find((w) => w.id === value);
  if (!item) return null;
  const Icon = icons[item.id];
  return <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><Icon className="size-4" />{item.name}</span>;
}
