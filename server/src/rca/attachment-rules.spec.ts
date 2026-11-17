import { ATTACHMENT_TYPE_PATTERN, attachmentStorageKey } from './attachment-rules';

describe('attachmentStorageKey', () => {
  it('places the file under its RCA and timeline event', () => {
    expect(attachmentStorageKey('rca-1', 'event-1', 'belt.jpg')).toMatch(
      /^rcas\/rca-1\/timeline\/event-1\/[0-9a-f-]{36}-belt\.jpg$/,
    );
  });

  it('removes path separators and spaces from the file name', () => {
    const key = attachmentStorageKey('rca-1', 'event-1', '../BMS alarm log (export).pdf');
    expect(key).toMatch(/\/[0-9a-f-]{36}-BMS-alarm-log-export-\.pdf$/);
    expect(key.split('/')).toHaveLength(5);
  });

  it('gives two uploads of the same file different keys', () => {
    expect(attachmentStorageKey('r', 'e', 'a.png')).not.toBe(
      attachmentStorageKey('r', 'e', 'a.png'),
    );
  });
});

describe('ATTACHMENT_TYPE_PATTERN', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])('accepts %s', (type) => {
    expect(ATTACHMENT_TYPE_PATTERN.test(type)).toBe(true);
  });

  it.each(['text/html', 'image/svg+xml', 'application/pdfx', 'xapplication/pdf'])(
    'rejects %s',
    (type) => {
      expect(ATTACHMENT_TYPE_PATTERN.test(type)).toBe(false);
    },
  );
});
