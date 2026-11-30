/** 1234 s -> "20:34"; 3725 s -> "1:02:05". */
export function formatDuration(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** 348 s/km -> "5:48 /km". */
export function formatPace(sPerKm: number | null | undefined): string {
  if (sPerKm == null || !Number.isFinite(sPerKm) || sPerKm <= 0) return '–';
  return `${formatDuration(sPerKm)} /km`;
}

/** 5230 m -> "5,23 km". */
export function formatDistance(m: number): string {
  return `${(m / 1000).toFixed(2).replace('.', ',')} km`;
}

/** 0.0612 -> "+6%"; -0.06 -> "−6%". */
export function formatPercent(ratio: number): string {
  const pct = Math.round(ratio * 100);
  if (pct === 0) return '0%';
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2026-11" -> "nov/2026". */
export function formatMonth(key: string): string {
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1]}/${y}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
