import { solarToLunar, dayLabel } from "../src/lunar";
const show = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const l = solarToLunar(dt);
  console.log(s, "→", l ? `${l.month}月${l.day} ${l.text}` : "null", "|", dayLabel(dt));
};
["2026-02-17", "2026-09-25", "2026-12-05", "2026-12-07", "2026-12-22", "2026-12-24", "2027-01-01", "2026-02-04", "2026-06-19", "2027-02-05", "2027-02-06", "2025-01-28", "2025-01-29", "2024-02-10", "2025-10-06", "2026-08-19"].forEach(show);
