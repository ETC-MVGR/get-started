/**
 * Dynamic academic timetable calculator for 4-year undergraduate batches.
 * Academic year rolls over every June (month index 5):
 * e.g. in Dec 2026 (AY 2026-27):
 *   - 2026 batch (2026-2030) -> 1st Year
 *   - 2025 batch (2025-2029) -> 2nd Year
 *   - 2024 batch (2024-2028) -> 3rd Year
 *   - 2023 batch (2023-2027) -> 4th Year
 *   - 2022 or earlier        -> Alumni
 */

export interface BatchOption {
  value: string;
  label: string;
  shortLabel: string;
  academicYearLabel: string;
}

export function getAcademicStartYear(now: Date = new Date()): number {
  return now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
}

function ordinalYear(n: number): string {
  if (n === 1) return '1st Year';
  if (n === 2) return '2nd Year';
  if (n === 3) return '3rd Year';
  if (n === 4) return '4th Year';
  return 'Alumni';
}

export function computeYearFromBatch(batchInput: string, now: Date = new Date()): string {
  const trimmed = batchInput.trim();
  if (!trimmed) return '';

  if (/^\d{4}$/.test(trimmed)) {
    const joinYear = parseInt(trimmed, 10);
    const ayStart = getAcademicStartYear(now);
    const diff = ayStart - joinYear + 1;
    if (diff < 1) return `Incoming (${joinYear} batch)`;
    if (diff <= 4) return ordinalYear(diff);
    return 'Alumni';
  }

  return trimmed;
}

export function formatBatchDisplay(storedYear: string, now: Date = new Date()): string {
  const trimmed = storedYear.trim();
  if (!trimmed) return 'Not set';
  if (/^\d{4}$/.test(trimmed)) {
    const joinYear = parseInt(trimmed, 10);
    const gradYear = joinYear + 4;
    const computed = computeYearFromBatch(trimmed, now);
    return `${computed} (${joinYear}–${gradYear} batch)`;
  }
  return trimmed;
}

export function getBatchYearOptions(now: Date = new Date()): BatchOption[] {
  const ayStart = getAcademicStartYear(now);
  const options: BatchOption[] = [];

  for (let offset = 0; offset <= 3; offset += 1) {
    const joinYear = ayStart - offset;
    const gradYear = joinYear + 4;
    const academicYearLabel = ordinalYear(offset + 1);
    options.push({
      value: String(joinYear),
      label: `${joinYear} batch (${joinYear}–${gradYear} · ${academicYearLabel})`,
      shortLabel: `${joinYear} (${academicYearLabel})`,
      academicYearLabel,
    });
  }

  const alumniYear = ayStart - 4;
  options.push({
    value: String(alumniYear),
    label: `${alumniYear} batch or earlier (Alumni)`,
    shortLabel: `${alumniYear} (Alumni)`,
    academicYearLabel: 'Alumni',
  });

  options.push(
    {
      value: 'Postgraduate',
      label: 'Postgraduate',
      shortLabel: 'Postgraduate',
      academicYearLabel: 'Postgraduate',
    },
    {
      value: 'Faculty / Mentor',
      label: 'Faculty / Mentor',
      shortLabel: 'Faculty / Mentor',
      academicYearLabel: 'Faculty / Mentor',
    },
  );

  return options;
}
