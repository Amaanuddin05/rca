import { formatSiteTime } from './rca-prompt-context';

describe('formatSiteTime', () => {
  it('shows times in the site time zone so they match technician notes', () => {
    expect(formatSiteTime(new Date('2026-03-04T04:45:00Z'), 'Asia/Kolkata')).toBe(
      '2026-03-04 10:15 GMT+05:30',
    );
  });

  it('handles midnight in 24-hour form and missing dates', () => {
    expect(formatSiteTime('2026-03-03T18:30:00Z', 'Asia/Kolkata')).toBe(
      '2026-03-04 00:00 GMT+05:30',
    );
    expect(formatSiteTime(null, 'Asia/Kolkata')).toBe('unknown');
  });
});
