import { useTheme } from "@/hooks/useTheme";
import type { ThemePreference } from "@/lib/theme";
import { SegmentedControl } from "./SegmentedControl";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/** Light / Dark / System. Remembered per browser; never forced by role. */
export function ThemeSelector({ className, dense }: { className?: string; dense?: boolean }) {
  const { preference, setPreference } = useTheme();
  return <SegmentedControl label="Theme" value={preference} onChange={setPreference} options={OPTIONS} className={className} dense={dense} />;
}
