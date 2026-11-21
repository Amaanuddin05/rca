import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RcaDetailDto } from '../rca/dto/rca.dto';
import { buildConversionForm, GotenbergService, PDF_OPTIONS } from './gotenberg.service';
import { buildFooterHtml, buildReportHtml, escapeHtml } from './report-html';

const rca = {
  number: 'RCA-0009',
  title: 'AHU-03 <tripped> & "hot"',
  status: 'APPROVED',
  method: 'FIVE_WHYS',
  owner: { name: 'Daniel Okafor' },
  workOrder: {
    number: 'WO-1042',
    asset: {
      tag: 'AHU-03',
      name: 'Air handling unit 03',
      location: { building: 'Building A', area: 'Level 2' },
    },
  },
  problemStatement: '<script>alert(1)</script>',
  problemWhat: 'AHU stopped',
  problemWhere: null,
  occurredAt: new Date('2026-03-04T04:45:00Z'),
  impact: null,
  peopleAffected: 120,
  downtimeMinutes: 180,
  rootCause: 'No belt check in the PM checklist',
  rootCauseCategory: 'METHOD',
  failureMode: { code: 'SPS', label: 'Spurious stop' },
  failureMechanism: null,
  failureCause: null,
  verificationCriteria: 'No belt trips for 6 months',
  verifyBy: null,
  verifiedAt: null,
  verificationResult: null,
  managerSummary: null,
  submittedAt: null,
  approvedAt: null,
  timelineEvents: [
    {
      occurredAt: new Date('2026-03-04T04:44:00Z'),
      description: 'BMS alarm',
      source: 'BMS log',
      attachments: [{ fileName: 'belt.jpg' }],
    },
  ],
  whySteps: [{ question: 'Why did it stop?', answer: 'Belt snapped', evidence: 'Photo' }],
  fishboneCauses: [],
  faultTreeNodes: [],
  actions: [],
  reviews: [],
} as unknown as RcaDetailDto;

describe('escapeHtml', () => {
  it('escapes markup characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('buildReportHtml', () => {
  const html = buildReportHtml(rca, null, new Date('2026-11-21T06:00:00Z'), 'Asia/Kolkata');

  it('escapes every value from the RCA', () => {
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('AHU-03 &lt;tripped&gt; &amp; &quot;hot&quot;');
  });

  it('includes every section, in order, with site-time dates', () => {
    const order = [
      '1. Problem',
      '2. Analysis',
      '3. Root cause',
      '4. Actions',
      '5. Verification',
    ].map((heading) => html.indexOf(heading));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain('4 Mar 2026, 10:15');
    expect(html).toContain('Files: belt.jpg');
    expect(html).toContain('Not recorded yet.');
  });

  it('adds the AI appendix only when there is a check', () => {
    expect(html).not.toContain('Appendix: AI review');
    const withCheck = buildReportHtml(
      rca,
      {
        checkedAt: new Date('2026-11-21T06:00:00Z'),
        suggestion: {
          score: 64,
          verdict: 'NEEDS_WORK',
          model: 'claude-opus-5-5',
          suggestions: ['Add an interim control'],
          checks: [{ criterion: 'ACTIONS_SMART', result: 'FAIL', comment: 'Dates too late' }],
        },
      },
      new Date(),
      'Asia/Kolkata',
    );
    expect(withCheck).toContain('Appendix: AI review');
    expect(withCheck).toContain('not a decision');
    expect(withCheck).toContain('Actions specific, owned and dated');
  });

  it('puts page numbers in the footer', () => {
    const footer = buildFooterHtml('RCA-0009', 'A & B');
    expect(footer).toContain('class="pageNumber"');
    expect(footer).toContain('class="totalPages"');
    expect(footer).toContain('A &amp; B');
  });
});

describe('Gotenberg', () => {
  const config = (url?: string) => ({ get: () => url }) as unknown as ConfigService;

  it('sends the files and A4 options as multipart form fields', () => {
    const form = buildConversionForm([
      { name: 'index.html', content: '<p>x</p>' },
      { name: 'footer.html', content: '<p>f</p>' },
    ]);
    const files = form.getAll('files') as File[];
    expect(files.map((file) => file.name)).toEqual(['index.html', 'footer.html']);
    for (const [name, value] of Object.entries(PDF_OPTIONS)) {
      expect(form.get(name)).toBe(value);
    }
  });

  it('posts to the Chromium HTML route and returns the PDF bytes', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(Buffer.from('%PDF-1.7'), { status: 200 }));
    const pdf = await new GotenbergService(config('http://127.0.0.1:3100/')).htmlToPdf([
      { name: 'index.html', content: '<p>x</p>' },
    ]);
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:3100/forms/chromium/convert/html');
    expect(pdf.toString()).toBe('%PDF-1.7');
    fetchMock.mockRestore();
  });

  it('answers 503 when it is not configured or not reachable', async () => {
    await expect(new GotenbergService(config()).htmlToPdf([])).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    const fetchMock = jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    await expect(
      new GotenbergService(config('http://127.0.0.1:3100')).htmlToPdf([]),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    fetchMock.mockRestore();
  });
});

describe('fault tree in the PDF', () => {
  const tree = {
    ...rca,
    method: 'FAULT_TREE',
    faultTreeNodes: [
      {
        id: 't',
        parentId: null,
        type: 'TOP_EVENT',
        gate: 'OR',
        label: 'GEN-01 failed to start',
        evidence: null,
        isRootCause: false,
      },
      {
        id: 'b',
        parentId: 't',
        type: 'INTERMEDIATE',
        gate: 'AND',
        label: 'Battery <flat>',
        evidence: null,
        isRootCause: false,
      },
      {
        id: 'c',
        parentId: 'b',
        type: 'BASIC',
        gate: null,
        label: 'Charger without supply',
        evidence: 'Breaker log',
        isRootCause: true,
      },
    ],
  } as unknown as RcaDetailDto;
  const html = buildReportHtml(tree, null, new Date(), 'Asia/Kolkata');

  it('nests child events under their parent with readable types and gates', () => {
    const top = html.indexOf('GEN-01 failed to start');
    const battery = html.indexOf('Battery &lt;flat&gt;');
    const charger = html.indexOf('Charger without supply');
    expect(top).toBeLessThan(battery);
    expect(battery).toBeLessThan(charger);
    expect(html.slice(battery, charger)).toContain('<ul>');
    expect(html).toContain('OR gate: any one below');
    expect(html).toContain('AND gate: all below together');
    expect(html).toContain('Basic event');
    expect(html).not.toContain('TOP_EVENT');
  });
});
