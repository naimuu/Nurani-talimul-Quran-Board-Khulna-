export const REEVALUATION_SUBJECTS = [
  "বাংলা",
  "ইংরেজি",
  "গণিত",
  "ভূগোল ও সমাজ",
  "ইসলাম শিক্ষা",
  "তালিমুল ইসলাম",
  "এসো আরবী শিখি",
] as const;

export type ReevaluationMarkEntry = {
  prev?: string;
  revised?: string;
};

export type ReevaluationMarksMap = Record<string, ReevaluationMarkEntry>;

const bnDigitsMap: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function parseMarkNumber(val?: string | number | null): number | null {
  if (val === undefined || val === null) return null;
  const str = String(val)
    .trim()
    .replace(/[০-৯]/g, (d) => bnDigitsMap[d] || d);
  if (!str) return null;
  const num = Number(str);
  return isNaN(num) ? null : num;
}

export function calculateMarksSummary(
  marks: ReevaluationMarksMap | undefined,
  subjects: readonly string[] = REEVALUATION_SUBJECTS
) {
  let totalPrev = 0;
  let totalRevised = 0;
  let hasPrev = false;
  let hasRevised = false;

  for (const sub of subjects) {
    const entry = marks?.[sub];
    const p = parseMarkNumber(entry?.prev);
    const r = parseMarkNumber(entry?.revised);
    if (p !== null) {
      totalPrev += p;
      hasPrev = true;
    }
    if (r !== null) {
      totalRevised += r;
      hasRevised = true;
    } else if (p !== null) {
      // Unchanged subject carries forward its previous mark so total & diff stay accurate
      totalRevised += p;
    }
  }

  const effectiveRevised = hasRevised ? totalRevised : hasPrev ? totalPrev : null;
  const diff =
    hasPrev && hasRevised && effectiveRevised !== null
      ? Math.round((effectiveRevised - totalPrev) * 100) / 100
      : null;
  const diffLabel =
    diff === null ? "—" : diff > 0 ? `+${diff}` : `${diff}`;

  return {
    totalPrev: hasPrev ? Math.round(totalPrev * 100) / 100 : null,
    totalRevised: hasRevised && effectiveRevised !== null ? Math.round(effectiveRevised * 100) / 100 : null,
    diff,
    diffLabel,
  };
}
