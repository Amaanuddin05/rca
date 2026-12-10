/** Formats the RCA sequence as a human-readable number, e.g. RCA-0007. */
export function formatRcaNumber(sequence: number): string {
  return `RCA-${String(sequence).padStart(4, '0')}`;
}

/** Sequence of an RCA number such as RCA-0001, or null when it is not one. */
export function parseRcaNumber(number: string): number | null {
  const match = /^RCA-(\d+)$/i.exec(number.trim());
  return match ? Number(match[1]) : null;
}
