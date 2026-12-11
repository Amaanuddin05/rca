import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { RcaDetailDto } from '../../rca/dto/rca.dto';
import { RcaService } from '../../rca/rca.service';
import { SimilarCasesService } from '../similar-cases.service';
import { AiToolError } from './ai-tool';
import { RcaHistoryToolsService } from './rca-history-tools.service';

const context = { rcaId: 'rca-current', workOrderId: 'wo-current', assetClassId: 'class-ahu' };

const earlierWorkOrder = {
  id: 'wo-0987',
  number: 'WO-0987',
  title: 'AHU-03 belt squeal',
  description: 'Loud squeal from the supply fan.',
  priority: 'MEDIUM',
  status: 'COMPLETED',
  technicianNotes: 'Belt glazed, retensioned.',
  reportedAt: new Date('2026-02-10T04:00:00Z'),
  completedAt: new Date('2026-02-10T06:30:00Z'),
  downtimeMinutes: 90,
  assetId: 'asset-ahu-03',
  rca: { sequence: 1, status: 'CLOSED', rootCause: 'No belt check in the PM checklist.' },
};

describe('RcaHistoryToolsService', () => {
  const assetFindUnique = jest.fn();
  const workOrderFindUnique = jest.fn();
  const rcaFindUnique = jest.fn();
  const prisma = {
    asset: { findUnique: assetFindUnique },
    workOrder: { findUnique: workOrderFindUnique },
    rca: { findUnique: rcaFindUnique },
  } as unknown as PrismaService;
  const search = jest.fn();
  const similarCases = { search } as unknown as SimilarCasesService;
  const rcaGet = jest.fn();
  const rcaService = { get: rcaGet } as unknown as RcaService;
  const config = { getOrThrow: () => 'Asia/Kolkata' } as unknown as ConfigService;
  const service = new RcaHistoryToolsService(prisma, similarCases, rcaService, config);
  const tool = (name: string) => service.tools.find((candidate) => candidate.name === name)!;

  beforeEach(() => jest.clearAllMocks());

  it('lists earlier work orders on an asset without the current one, in site time', async () => {
    assetFindUnique.mockResolvedValue({
      tag: 'AHU-03',
      name: 'Air handling unit 3',
      manufacturer: 'Carrier',
      model: '39HQ',
      installedAt: null,
      assetClass: { name: 'Air handling unit' },
      location: { building: 'Tower A', area: 'Level 2 plant room' },
      workOrders: [earlierWorkOrder],
    });

    const result = await tool('get_asset_history').execute(
      { assetTag: 'ahu-03 ', limit: 50 },
      context,
    );

    const [query] = assetFindUnique.mock.calls[0] as [
      { where: unknown; select: { workOrders: { where: unknown; take: number } } },
    ];
    expect(query.where).toEqual({ tag: 'AHU-03' });
    expect(query.select.workOrders.where).toEqual({ id: { not: 'wo-current' } });
    expect(query.select.workOrders.take).toBe(10);
    expect(result.data).toMatchObject({
      asset: { tag: 'AHU-03', assetClass: 'Air handling unit' },
      earlierWorkOrders: [
        {
          number: 'WO-0987',
          reportedAt: '2026-02-10 09:30 GMT+05:30',
          rca: { number: 'RCA-0001', status: 'CLOSED' },
        },
      ],
    });
    expect(result.sources).toEqual([
      {
        kind: 'WORK_ORDER',
        id: 'wo-0987',
        number: 'WO-0987',
        title: 'AHU-03 belt squeal',
        assetId: 'asset-ahu-03',
      },
    ]);
  });

  it('reports an unknown asset back to Claude', async () => {
    assetFindUnique.mockResolvedValue(null);
    await expect(
      tool('get_asset_history').execute({ assetTag: 'XYZ-1', limit: 5 }, context),
    ).rejects.toThrow(new AiToolError('No asset with tag XYZ-1'));
  });

  it('does not return the work order of the RCA being analysed', async () => {
    workOrderFindUnique.mockResolvedValue({
      ...earlierWorkOrder,
      id: 'wo-current',
      number: 'WO-1042',
      startedAt: null,
      asset: { tag: 'AHU-03', name: 'Air handling unit 3', assetClass: { name: 'AHU' } },
    });
    await expect(
      tool('get_work_order').execute({ number: 'WO-1042' }, context),
    ).rejects.toBeInstanceOf(AiToolError);
  });

  it('searches past RCAs for this RCA and its equipment class', async () => {
    search.mockResolvedValue([
      {
        id: 'rca-1',
        sequence: 1,
        title: 'AHU-07 fan belt failure',
        status: 'CLOSED',
        assetId: 'asset-ahu-07',
        assetTag: 'AHU-07',
        assetClass: 'Air handling unit',
        problemStatement: 'Supply fan stopped.',
        rootCause: 'Belt check missing from PM.',
        rank: 0.8,
      },
    ]);

    const result = await tool('search_past_rcas').execute(
      { query: 'belt', sameAssetClassOnly: true },
      context,
    );

    expect(search).toHaveBeenCalledWith('belt', {
      excludeRcaId: 'rca-current',
      assetClassId: 'class-ahu',
      sameClassOnly: true,
      limit: 10,
    });
    expect(result.data).toEqual([
      {
        number: 'RCA-0001',
        title: 'AHU-07 fan belt failure',
        status: 'CLOSED',
        asset: 'AHU-07 (Air handling unit)',
        problemStatement: 'Supply fan stopped.',
        rootCause: 'Belt check missing from PM.',
      },
    ]);
    expect(result.sources[0]).toMatchObject({ kind: 'RCA', number: 'RCA-0001' });
  });

  it('rejects an RCA number that is malformed, unknown or the current RCA', async () => {
    await expect(tool('get_rca').execute({ number: 'abc' }, context)).rejects.toThrow(
      'No RCA with number abc',
    );
    rcaFindUnique.mockResolvedValue({ id: 'rca-current' });
    await expect(tool('get_rca').execute({ number: 'RCA-0006' }, context)).rejects.toThrow(
      'RCA-0006 is the RCA being analysed',
    );
    expect(rcaFindUnique).toHaveBeenCalledWith({ where: { sequence: 6 }, select: { id: true } });
  });

  it('opens an earlier RCA with its actions and verification result', async () => {
    rcaFindUnique.mockResolvedValue({ id: 'rca-1' });
    rcaGet.mockResolvedValue(earlierRca);

    const result = await tool('get_rca').execute({ number: 'rca-0001' }, context);

    expect(rcaGet).toHaveBeenCalledWith('rca-1');
    expect(result.data).toContain('<rca number="RCA-0001" title="AHU-07 supply fan belt failure">');
    expect(result.data).toContain('PREVENTIVE: Add belt replacement to the AHU-07 task list');
    expect(result.data).toContain('Verification result: No belt failures on AHU-07 for 6 months.');
    expect(result.sources).toEqual([
      {
        kind: 'RCA',
        id: 'rca-1',
        number: 'RCA-0001',
        title: 'AHU-07 supply fan belt failure',
        assetId: 'asset-ahu-07',
      },
    ]);
  });

  it('opens an earlier work order with its asset', async () => {
    workOrderFindUnique.mockResolvedValue({
      ...earlierWorkOrder,
      startedAt: new Date('2026-02-10T04:30:00Z'),
      asset: { tag: 'AHU-03', name: 'Air handling unit 3', assetClass: { name: 'AHU' } },
    });

    const result = await tool('get_work_order').execute({ number: 'wo-0987' }, context);

    expect(workOrderFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { number: 'WO-0987' } }),
    );
    expect(result.data).toMatchObject({
      number: 'WO-0987',
      startedAt: '2026-02-10 10:00 GMT+05:30',
      asset: 'AHU-03 (Air handling unit 3), class AHU',
    });
    expect(result.sources.map((source) => source.number)).toEqual(['WO-0987']);
  });
});

const earlierRca = {
  id: 'rca-1',
  number: 'RCA-0001',
  title: 'AHU-07 supply fan belt failure',
  status: 'CLOSED',
  method: 'FIVE_WHYS',
  workOrder: {
    number: 'WO-0950',
    title: 'AHU-07 stopped',
    description: 'Supply fan stopped.',
    reportedAt: new Date('2026-01-12T04:00:00Z'),
    startedAt: null,
    completedAt: null,
    downtimeMinutes: 240,
    technicianNotes: 'Belt snapped.',
    asset: {
      id: 'asset-ahu-07',
      tag: 'AHU-07',
      name: 'Air handling unit 7',
      manufacturer: 'Nordair',
      model: 'NX-40',
      assetClass: { name: 'Air handling unit' },
      location: { site: 'HQ', building: 'Building A', area: 'Level 5' },
    },
  },
  timelineEvents: [],
  problemWhat: 'Supply fan stopped',
  problemWhere: null,
  occurredAt: null,
  impact: null,
  peopleAffected: null,
  downtimeMinutes: 240,
  problemStatement: 'AHU-07 stopped when the fan belt broke.',
  whySteps: [],
  rootCause: 'No belt replacement interval in the task list.',
  rootCauseCategory: 'METHOD',
  failureMode: null,
  failureMechanism: null,
  failureCause: null,
  actions: [
    {
      type: 'PREVENTIVE',
      description: 'Add belt replacement to the AHU-07 task list',
      successCriterion: 'Task list updated',
      owner: { name: 'Daniel Okafor', jobTitle: 'Maintenance Planner' },
      dueDate: new Date('2026-02-01T00:00:00Z'),
      status: 'DONE',
    },
  ],
  verificationCriteria: 'No belt failures for 6 months',
  verifyBy: null,
  verifiedAt: new Date('2026-08-01T04:00:00Z'),
  verificationResult: 'No belt failures on AHU-07 for 6 months.',
} as unknown as RcaDetailDto;
