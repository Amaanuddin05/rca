/** Formats the RCA sequence as a human-readable number, e.g. RCA-0007. */
export function formatRcaNumber(sequence: number): string {
  return `RCA-${String(sequence).padStart(4, '0')}`;
}
