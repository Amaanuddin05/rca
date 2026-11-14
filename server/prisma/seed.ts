import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  ActionStatus,
  ActionType,
  FailureCodeType,
  FaultTreeGate,
  FaultTreeNodeType,
  FishboneCategory,
  PrismaClient,
  RcaMethod,
  RcaStatus,
  ReviewDecision,
  UserRole,
  WorkOrderPriority,
  WorkOrderStatus,
} from '../src/generated/prisma/client';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/** Timestamps are written with the site's UTC offset so they read naturally. */
const at = (localDateTime: string): Date => new Date(`${localDateTime}+05:30`);
const daysFromNow = (days: number): Date => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const USERS = [
  { key: 'ravi', name: 'Ravi Kumar', role: UserRole.TECHNICIAN, jobTitle: 'HVAC Technician' },
  { key: 'sara', name: 'Sara Ahmed', role: UserRole.TECHNICIAN, jobTitle: 'Electrical Technician' },
  { key: 'daniel', name: 'Daniel Okafor', role: UserRole.PLANNER, jobTitle: 'Maintenance Planner' },
  { key: 'priya', name: 'Priya Nair', role: UserRole.REVIEWER, jobTitle: 'Maintenance Supervisor' },
  { key: 'james', name: 'James Carter', role: UserRole.REVIEWER, jobTitle: 'Quality and HSE Lead' },
  { key: 'elena', name: 'Elena Rossi', role: UserRole.MANAGER, jobTitle: 'Engineering Manager' },
] as const;
type UserKey = (typeof USERS)[number]['key'];

const ASSET_CLASSES = [
  {
    code: 'AHU',
    name: 'Air handling unit',
    description: 'Central air handling units with supply/return fans, coils and filters',
  },
  { code: 'CHL', name: 'Chiller', description: 'Water-cooled and air-cooled chillers' },
  {
    code: 'CTW',
    name: 'Cooling tower',
    description: 'Open-circuit cooling towers serving chillers',
  },
  {
    code: 'PMP',
    name: 'Pump',
    description: 'Centrifugal pumps for chilled, condenser and heating water',
  },
  { code: 'BLR', name: 'Boiler', description: 'Gas-fired hot water boilers' },
  { code: 'GEN', name: 'Emergency generator', description: 'Diesel standby generators with ATS' },
  { code: 'LFT', name: 'Lift', description: 'Passenger and goods lifts' },
  { code: 'FCU', name: 'Fan coil unit', description: 'Terminal fan coil units' },
] as const;
type ClassCode = (typeof ASSET_CLASSES)[number]['code'];

const ALL: readonly ClassCode[] = [];

/**
 * ISO 14224-style code lists. Failure modes are narrowed to the equipment
 * classes where they make sense; mechanisms and causes apply to all classes.
 */
const FAILURE_CODES: {
  type: FailureCodeType;
  code: string;
  label: string;
  description: string;
  classes: readonly ClassCode[];
}[] = [
  {
    type: FailureCodeType.MODE,
    code: 'BRD',
    label: 'Breakdown',
    description: 'Serious damage; the unit stops and cannot run',
    classes: ALL,
  },
  {
    type: FailureCodeType.MODE,
    code: 'FTS',
    label: 'Fail to start on demand',
    description: 'Does not start when required',
    classes: ['AHU', 'CHL', 'PMP', 'BLR', 'GEN', 'FCU'],
  },
  {
    type: FailureCodeType.MODE,
    code: 'SPS',
    label: 'Spurious stop',
    description: 'Unexpected shutdown or trip during operation',
    classes: ['AHU', 'CHL', 'CTW', 'PMP', 'BLR', 'GEN'],
  },
  {
    type: FailureCodeType.MODE,
    code: 'OHE',
    label: 'Overheating',
    description: 'Excessive temperature of parts or medium',
    classes: ALL,
  },
  {
    type: FailureCodeType.MODE,
    code: 'VIB',
    label: 'Vibration',
    description: 'Abnormal vibration',
    classes: ['AHU', 'CHL', 'CTW', 'PMP', 'GEN', 'FCU'],
  },
  {
    type: FailureCodeType.MODE,
    code: 'NOI',
    label: 'Noise',
    description: 'Abnormal noise',
    classes: ALL,
  },
  {
    type: FailureCodeType.MODE,
    code: 'ELU',
    label: 'External leakage - utility medium',
    description: 'Leak of water, oil or refrigerant to the outside',
    classes: ['CHL', 'CTW', 'PMP', 'BLR', 'GEN', 'FCU', 'AHU'],
  },
  {
    type: FailureCodeType.MODE,
    code: 'LOO',
    label: 'Low output',
    description: 'Delivered capacity below specification',
    classes: ['AHU', 'CHL', 'CTW', 'PMP', 'BLR', 'FCU'],
  },
  {
    type: FailureCodeType.MODE,
    code: 'PDE',
    label: 'Parameter deviation',
    description: 'Monitored parameter outside tolerance (pressure, temperature)',
    classes: ALL,
  },
  {
    type: FailureCodeType.MODE,
    code: 'FTF',
    label: 'Fail to function',
    description: 'Function not performed on demand (doors, interlocks)',
    classes: ['LFT', 'GEN'],
  },
  {
    type: FailureCodeType.MODE,
    code: 'STD',
    label: 'Structural deficiency',
    description: 'Material damage such as cracks or wear of structure',
    classes: ALL,
  },
  {
    type: FailureCodeType.MODE,
    code: 'AIR',
    label: 'Abnormal instrument reading',
    description: 'False or erratic alarm or reading',
    classes: ALL,
  },

  {
    type: FailureCodeType.MECHANISM,
    code: '1.1',
    label: 'Leakage',
    description: 'Mechanical: leakage through seals or joints',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '1.3',
    label: 'Clearance / alignment failure',
    description: 'Mechanical: misalignment or wrong clearance',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '1.5',
    label: 'Looseness',
    description: 'Mechanical: loose belts, fasteners or connections',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '1.6',
    label: 'Sticking',
    description: 'Mechanical: seizure or jamming of moving parts',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '2.2',
    label: 'Corrosion',
    description: 'Material: chemical or electrochemical attack',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '2.4',
    label: 'Wear',
    description: 'Material: abrasive or adhesive wear',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '2.5',
    label: 'Breakage',
    description: 'Material: fracture or snapping',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '2.6',
    label: 'Fatigue',
    description: 'Material: cyclic loading cracks',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '3.1',
    label: 'Overheating',
    description: 'Material damage from overheating',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '4.1',
    label: 'Short circuiting',
    description: 'Electrical: short circuit',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '4.3',
    label: 'No power / voltage',
    description: 'Electrical: missing or insufficient supply',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '5.1',
    label: 'Control failure',
    description: 'Instrument: control or interlock failure',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '5.4',
    label: 'Out of adjustment',
    description: 'Instrument: setpoint or calibration drift',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '6.1',
    label: 'Blockage / plugged',
    description: 'External: fouling, clogging or blockage',
    classes: ALL,
  },
  {
    type: FailureCodeType.MECHANISM,
    code: '6.2',
    label: 'Contamination',
    description: 'External: dirt, debris or water contamination',
    classes: ALL,
  },

  {
    type: FailureCodeType.CAUSE,
    code: '1.0',
    label: 'Design-related',
    description: 'Inadequate design or specification (capacity, material)',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '2.0',
    label: 'Fabrication / installation',
    description: 'Error during manufacture, installation or commissioning',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '3.0',
    label: 'Maintenance-related',
    description: 'Failure related to operation or maintenance (general)',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '3.2',
    label: 'Operating error',
    description: 'Wrong operation or mistake during operation',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '3.3',
    label: 'Maintenance error',
    description: 'Mistake or omission during maintenance',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '3.4',
    label: 'Expected wear and tear',
    description: 'Normal wear for the operating time',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '4.1',
    label: 'Documentation error',
    description: 'Wrong or missing procedures, checklists or drawings',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '4.2',
    label: 'Management error',
    description: 'Planning, contract or organisational failure',
    classes: ALL,
  },
  {
    type: FailureCodeType.CAUSE,
    code: '5.4',
    label: 'Cascading failure',
    description: 'Caused by failure of another unit',
    classes: ALL,
  },
];

async function clearDatabase(): Promise<void> {
  await prisma.$transaction([
    prisma.aiInteraction.deleteMany(),
    prisma.rcaReview.deleteMany(),
    prisma.capaAction.deleteMany(),
    prisma.faultTreeNode.deleteMany(),
    prisma.fishboneCause.deleteMany(),
    prisma.whyStep.deleteMany(),
    prisma.timelineEvent.deleteMany(),
    prisma.rca.deleteMany(),
    prisma.workOrder.deleteMany(),
    prisma.asset.deleteMany(),
    prisma.failureCode.deleteMany(),
    prisma.assetClass.deleteMany(),
    prisma.location.deleteMany(),
    prisma.user.deleteMany(),
  ]);
  await prisma.$executeRaw`ALTER SEQUENCE "Rca_sequence_seq" RESTART WITH 1`;
}

async function main(): Promise<void> {
  await clearDatabase();

  const users = {} as Record<UserKey, string>;
  for (const user of USERS) {
    const created = await prisma.user.create({
      data: {
        name: user.name,
        email: `${user.key}@example.com`,
        role: user.role,
        jobTitle: user.jobTitle,
      },
    });
    users[user.key] = created.id;
  }

  const classes = {} as Record<ClassCode, string>;
  for (const assetClass of ASSET_CLASSES) {
    const created = await prisma.assetClass.create({ data: assetClass });
    classes[assetClass.code] = created.id;
  }

  for (const failureCode of FAILURE_CODES) {
    const { classes: classCodes, ...data } = failureCode;
    await prisma.failureCode.create({
      data: {
        ...data,
        assetClasses: { connect: classCodes.map((code) => ({ id: classes[code] })) },
      },
    });
  }
  const codeId = async (type: FailureCodeType, code: string): Promise<string> =>
    (await prisma.failureCode.findUniqueOrThrow({ where: { type_code: { type, code } } })).id;

  const locationSpecs = [
    ...[1, 2, 3, 4, 5, 6].map((level) => ['Building A', `Level ${level} plant room`]),
    ['Building A', 'Roof plant'],
    ['Building A', 'Basement plant room'],
    ['Building A', 'Lift core'],
    ['Building A', 'Level 2 east wing'],
    ['Building B', 'Level 1 plant room'],
    ['Building B', 'Level 3 plant room'],
    ['Building B', 'Roof plant'],
    ['Building B', 'Lift core'],
  ] as const;
  const locations = new Map<string, string>();
  for (const [building, area] of locationSpecs) {
    const created = await prisma.location.create({
      data: { site: 'Harbour Point Campus', building, area },
    });
    locations.set(`${building}|${area}`, created.id);
  }
  const loc = (building: string, area: string): string => {
    const id = locations.get(`${building}|${area}`);
    if (!id) throw new Error(`Unknown location ${building} / ${area}`);
    return id;
  };

  const assetSpecs: {
    tag: string;
    name: string;
    cls: ClassCode;
    building: string;
    area: string;
    manufacturer: string;
    model: string;
    installed: string;
  }[] = [];
  const ahuLocations: [string, string][] = [
    ['Building A', 'Level 1 plant room'],
    ['Building A', 'Level 1 plant room'],
    ['Building A', 'Level 2 plant room'],
    ['Building A', 'Level 3 plant room'],
    ['Building A', 'Level 3 plant room'],
    ['Building A', 'Level 4 plant room'],
    ['Building A', 'Level 5 plant room'],
    ['Building A', 'Level 6 plant room'],
    ['Building A', 'Roof plant'],
    ['Building B', 'Level 1 plant room'],
    ['Building B', 'Level 1 plant room'],
    ['Building B', 'Level 3 plant room'],
    ['Building B', 'Level 3 plant room'],
    ['Building B', 'Roof plant'],
  ];
  ahuLocations.forEach(([building, area], index) => {
    const number = String(index + 1).padStart(2, '0');
    assetSpecs.push({
      tag: `AHU-${number}`,
      name: `Air handling unit ${number}`,
      cls: 'AHU',
      building,
      area,
      manufacturer: 'Nordair',
      model: index < 9 ? 'NX-40 belt drive' : 'NX-60 belt drive',
      installed: index < 9 ? '2019-06-01T09:00:00' : '2021-02-15T09:00:00',
    });
  });
  assetSpecs.push(
    {
      tag: 'CH-01',
      name: 'Chiller 01',
      cls: 'CHL',
      building: 'Building A',
      area: 'Basement plant room',
      manufacturer: 'Polarion',
      model: 'WC-800 centrifugal',
      installed: '2019-05-10T09:00:00',
    },
    {
      tag: 'CH-02',
      name: 'Chiller 02',
      cls: 'CHL',
      building: 'Building A',
      area: 'Basement plant room',
      manufacturer: 'Polarion',
      model: 'WC-800 centrifugal',
      installed: '2019-05-10T09:00:00',
    },
    {
      tag: 'CT-01',
      name: 'Cooling tower 01',
      cls: 'CTW',
      building: 'Building A',
      area: 'Roof plant',
      manufacturer: 'Aquatherm',
      model: 'CT-300',
      installed: '2019-05-20T09:00:00',
    },
    {
      tag: 'CHWP-01',
      name: 'Chilled water pump 01',
      cls: 'PMP',
      building: 'Building A',
      area: 'Basement plant room',
      manufacturer: 'Hydraflow',
      model: 'HF-150 end suction',
      installed: '2019-05-12T09:00:00',
    },
    {
      tag: 'CHWP-02',
      name: 'Chilled water pump 02',
      cls: 'PMP',
      building: 'Building A',
      area: 'Basement plant room',
      manufacturer: 'Hydraflow',
      model: 'HF-150 end suction',
      installed: '2019-05-12T09:00:00',
    },
    {
      tag: 'BLR-01',
      name: 'Boiler 01',
      cls: 'BLR',
      building: 'Building B',
      area: 'Roof plant',
      manufacturer: 'Calorex',
      model: 'CG-500 condensing',
      installed: '2021-01-20T09:00:00',
    },
    {
      tag: 'GEN-01',
      name: 'Emergency generator 01',
      cls: 'GEN',
      building: 'Building A',
      area: 'Basement plant room',
      manufacturer: 'Voltmaster',
      model: 'VD-750 diesel',
      installed: '2019-04-01T09:00:00',
    },
    {
      tag: 'LIFT-A1',
      name: 'Passenger lift A1',
      cls: 'LFT',
      building: 'Building A',
      area: 'Lift core',
      manufacturer: 'Ascendo',
      model: 'MRL-1600',
      installed: '2019-03-01T09:00:00',
    },
    {
      tag: 'LIFT-B1',
      name: 'Passenger lift B1',
      cls: 'LFT',
      building: 'Building B',
      area: 'Lift core',
      manufacturer: 'Ascendo',
      model: 'MRL-1600',
      installed: '2021-01-10T09:00:00',
    },
    {
      tag: 'FCU-2-07',
      name: 'Fan coil unit 2-07',
      cls: 'FCU',
      building: 'Building A',
      area: 'Level 2 east wing',
      manufacturer: 'Nordair',
      model: 'FC-12',
      installed: '2019-06-15T09:00:00',
    },
  );
  const assets = {} as Record<string, string>;
  for (const spec of assetSpecs) {
    const created = await prisma.asset.create({
      data: {
        tag: spec.tag,
        name: spec.name,
        assetClassId: classes[spec.cls],
        locationId: loc(spec.building, spec.area),
        manufacturer: spec.manufacturer,
        model: spec.model,
        installedAt: at(spec.installed),
      },
    });
    assets[spec.tag] = created.id;
  }

  type WorkOrderSpec = {
    number: string;
    title: string;
    description: string;
    asset: string;
    priority: WorkOrderPriority;
    status: WorkOrderStatus;
    technician?: UserKey;
    technicianNotes?: string;
    reportedAt: string;
    startedAt?: string;
    completedAt?: string;
    downtimeMinutes?: number;
  };
  const workOrderSpecs: WorkOrderSpec[] = [
    {
      number: 'WO-0987',
      title: 'AHU-07 stopped - Level 5 no airflow',
      description:
        'Helpdesk ticket: Level 5 meeting rooms stuffy, no air from diffusers. BMS shows AHU-07 supply fan failed.',
      asset: 'AHU-07',
      priority: WorkOrderPriority.HIGH,
      status: WorkOrderStatus.CLOSED,
      technician: 'ravi',
      technicianNotes:
        'Supply fan belt broken and thrown off pulley. Remaining belt glazed and cracked. Replaced belt set, aligned pulleys, re-tensioned. Unit running. Belt had no date marking.',
      reportedAt: '2025-11-18T08:40:00',
      startedAt: '2025-11-18T09:05:00',
      completedAt: '2025-11-18T11:20:00',
      downtimeMinutes: 160,
    },
    {
      number: 'WO-1003',
      title: 'CHWP-01 leaking at mechanical seal',
      description: 'Water pooling under chilled water pump 01. Pump still running.',
      asset: 'CHWP-01',
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.CLOSED,
      technician: 'ravi',
      technicianNotes:
        'Mechanical seal failed 5 weeks after motor replacement by contractor. Coupling misaligned 0.6 mm. Replaced seal and laser-aligned coupling.',
      reportedAt: '2025-12-09T14:10:00',
      startedAt: '2025-12-10T08:30:00',
      completedAt: '2025-12-10T15:00:00',
      downtimeMinutes: 390,
    },
    {
      number: 'WO-1015',
      title: 'LIFT-A1 entrapment - doors would not open at L4',
      description: 'Two staff trapped in lift A1 for 25 minutes. Released by lift contractor.',
      asset: 'LIFT-A1',
      priority: WorkOrderPriority.CRITICAL,
      status: WorkOrderStatus.CLOSED,
      technician: 'sara',
      technicianNotes:
        'Door light curtain dirty with construction dust from L4 fit-out. Door operator kept reopening then faulted. Cleaned light curtain and sill, tested 20 cycles OK.',
      reportedAt: '2026-01-14T16:45:00',
      startedAt: '2026-01-14T16:55:00',
      completedAt: '2026-01-14T18:10:00',
      downtimeMinutes: 85,
    },
    {
      number: 'WO-1028',
      title: 'BLR-01 burner lockout - no heating Building B',
      description: 'Building B heating off overnight. Boiler BLR-01 in lockout in the morning.',
      asset: 'BLR-01',
      priority: WorkOrderPriority.HIGH,
      status: WorkOrderStatus.CLOSED,
      technician: 'sara',
      technicianNotes:
        'Gas pressure switch set to 18 mbar instead of 15 mbar after gas meter work by utility contractor the previous day. Reset to manufacturer value and recommissioned.',
      reportedAt: '2026-02-02T07:20:00',
      startedAt: '2026-02-02T07:50:00',
      completedAt: '2026-02-02T10:05:00',
      downtimeMinutes: 600,
    },
    {
      number: 'WO-1042',
      title: 'Air Handling Unit AHU-03 tripped. Level 2 offices too hot.',
      description:
        'Helpdesk ticket raised by Level 2 reception: offices too hot and stuffy since mid-morning. BMS alarm on AHU-03. About 120 staff on the floor.',
      asset: 'AHU-03',
      priority: WorkOrderPriority.HIGH,
      status: WorkOrderStatus.COMPLETED,
      technician: 'ravi',
      technicianNotes:
        'BMS alarm log: fan motor overload at 10:14, unit stopped 10:15. Found supply fan belt snapped, pieces in fan section. Remaining belt worn and loose, sides glazed. Belt label shows 2023, so about 3 years old. Replaced the fan belt, set tension to manufacturer value, reset overload and restarted the unit at 13:15. Photo of broken belt attached. Belt is not on our quarterly checklist.',
      reportedAt: '2026-03-04T10:15:00',
      startedAt: '2026-03-04T10:40:00',
      completedAt: '2026-03-04T13:15:00',
      downtimeMinutes: 180,
    },
    {
      number: 'WO-1057',
      title: 'Chiller CH-02 high pressure trip - Building A cooling reduced',
      description:
        'CH-02 tripped on high condenser pressure at 14:30 during a hot afternoon. CH-01 alone could not hold chilled water temperature; upper floors warm.',
      asset: 'CH-02',
      priority: WorkOrderPriority.HIGH,
      status: WorkOrderStatus.COMPLETED,
      technician: 'ravi',
      technicianNotes:
        'Condenser approach temperature 9 K (normal 2-3 K). Opened condenser heads: tubes heavily scaled. Water treatment dosing pump on CT-01 empty, no chemical deliveries since the water treatment contract expired in January. Tubes brushed, chiller restarted 19:00. Temporary manual dosing arranged.',
      reportedAt: '2026-05-21T14:30:00',
      startedAt: '2026-05-21T14:50:00',
      completedAt: '2026-05-21T19:00:00',
      downtimeMinutes: 270,
    },
    {
      number: 'WO-1061',
      title: 'GEN-01 failed to start during monthly test',
      description:
        'Generator GEN-01 did not start during the monthly no-load test. Building A has no standby power until fixed.',
      asset: 'GEN-01',
      priority: WorkOrderPriority.CRITICAL,
      status: WorkOrderStatus.COMPLETED,
      technician: 'sara',
      technicianNotes:
        'Starter cranked slowly then stopped. Battery voltage 10.9 V. Battery charger output 0 V - charger supply breaker found off. Batteries replaced and charger restored. Test run OK. Not clear when breaker was switched off.',
      reportedAt: '2026-06-03T09:00:00',
      startedAt: '2026-06-03T09:15:00',
      completedAt: '2026-06-03T13:30:00',
      downtimeMinutes: 270,
    },
    {
      number: 'WO-1066',
      title: 'FCU-2-07 noisy in meeting room 2.14',
      description: 'Rattling noise from ceiling fan coil in meeting room 2.14.',
      asset: 'FCU-2-07',
      priority: WorkOrderPriority.LOW,
      status: WorkOrderStatus.OPEN,
      reportedAt: '2026-10-28T11:00:00',
    },
    {
      number: 'WO-1070',
      title: 'AHU-11 filter differential pressure high',
      description: 'BMS warning: AHU-11 filter DP 280 Pa, above 250 Pa alarm limit.',
      asset: 'AHU-11',
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.IN_PROGRESS,
      technician: 'ravi',
      technicianNotes: 'Bag filters loaded. Replacement filters ordered.',
      reportedAt: '2026-11-03T08:20:00',
      startedAt: '2026-11-03T10:00:00',
    },
    {
      number: 'WO-1072',
      title: 'CT-01 fan vibration alarm',
      description: 'Cooling tower CT-01 fan vibration switch tripped twice this week.',
      asset: 'CT-01',
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.ON_HOLD,
      technician: 'ravi',
      technicianNotes:
        'Gearbox oil level OK. One fan blade pitch different. Waiting for blade kit from supplier.',
      reportedAt: '2026-11-05T13:40:00',
      startedAt: '2026-11-06T09:00:00',
    },
    {
      number: 'WO-1075',
      title: 'AHU-05 supply air temperature unstable',
      description:
        'Level 3 occupants report hot and cold swings. Supply air temperature hunting on BMS trend.',
      asset: 'AHU-05',
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.COMPLETED,
      technician: 'sara',
      technicianNotes:
        'Chilled water valve actuator linkage slipping on spindle. Tightened and re-stroked valve. Control loop stable after 2 hours.',
      reportedAt: '2026-11-07T09:30:00',
      startedAt: '2026-11-07T11:00:00',
      completedAt: '2026-11-07T14:00:00',
      downtimeMinutes: 0,
    },
    {
      number: 'WO-1078',
      title: 'CHWP-02 will not start on changeover',
      description: 'Duty/standby changeover failed: CHWP-02 did not start, CHWP-01 kept running.',
      asset: 'CHWP-02',
      priority: WorkOrderPriority.HIGH,
      status: WorkOrderStatus.OPEN,
      reportedAt: '2026-11-11T06:10:00',
    },
    {
      number: 'WO-1080',
      title: 'LIFT-B1 levelling fault at ground floor',
      description:
        'Lift B1 stops about 3 cm below the ground floor sill. Trip hazard reported by security.',
      asset: 'LIFT-B1',
      priority: WorkOrderPriority.MEDIUM,
      status: WorkOrderStatus.OPEN,
      reportedAt: '2026-11-12T15:25:00',
    },
  ];
  const workOrders = {} as Record<string, string>;
  for (const spec of workOrderSpecs) {
    const created = await prisma.workOrder.create({
      data: {
        number: spec.number,
        title: spec.title,
        description: spec.description,
        assetId: assets[spec.asset],
        priority: spec.priority,
        status: spec.status,
        technicianId: spec.technician ? users[spec.technician] : null,
        technicianNotes: spec.technicianNotes ?? null,
        reportedAt: at(spec.reportedAt),
        startedAt: spec.startedAt ? at(spec.startedAt) : null,
        completedAt: spec.completedAt ? at(spec.completedAt) : null,
        downtimeMinutes: spec.downtimeMinutes ?? null,
      },
    });
    workOrders[spec.number] = created.id;
  }

  // RCA-0001: earlier belt failure. The preventive action was applied to one unit only.
  await prisma.rca.create({
    data: {
      title: 'AHU-07 supply fan belt failure',
      workOrderId: workOrders['WO-0987'],
      ownerId: users.daniel,
      method: RcaMethod.FIVE_WHYS,
      status: RcaStatus.CLOSED,
      problemWhat: 'AHU-07 supply fan stopped after the drive belt broke',
      problemWhere: 'Building A, Level 5 plant room',
      occurredAt: at('2025-11-18T08:30:00'),
      impact: 'Level 5 meeting rooms without ventilation for 2 h 40 min',
      peopleAffected: 60,
      downtimeMinutes: 160,
      problemStatement:
        'On 18 November 2025 at 08:30, AHU-07 stopped when its supply fan belt broke, leaving Level 5 (about 60 staff) without ventilation for 2 hours 40 minutes.',
      rootCause: 'AHU-07 task list had no belt replacement interval, so the belt ran to failure.',
      rootCauseCategory: FishboneCategory.METHOD,
      failureModeId: await codeId(FailureCodeType.MODE, 'BRD'),
      failureMechanismId: await codeId(FailureCodeType.MECHANISM, '2.4'),
      failureCauseId: await codeId(FailureCodeType.CAUSE, '4.1'),
      verificationCriteria: 'No belt failure on AHU-07 for 6 months',
      verifyBy: at('2026-05-18T09:00:00'),
      verifiedAt: at('2026-05-20T09:00:00'),
      verificationResult: 'No belt failures on AHU-07 since November. Verified.',
      submittedAt: at('2025-11-24T10:00:00'),
      approvedAt: at('2025-11-26T15:00:00'),
      closedAt: at('2026-05-20T09:00:00'),
      whySteps: {
        create: [
          {
            position: 1,
            question: 'Why did AHU-07 stop?',
            answer: 'The supply fan belt broke.',
            evidence: 'Technician notes, BMS fan failure alarm',
          },
          {
            position: 2,
            question: 'Why did the belt break?',
            answer: 'It was glazed and cracked from wear.',
            evidence: 'Belt condition seen on site',
          },
          {
            position: 3,
            question: 'Why was a worn belt still in service?',
            answer: 'There was no planned belt replacement for AHU-07.',
            evidence: 'AHU-07 task list in CMMS',
          },
        ],
      },
      actions: {
        create: [
          {
            type: ActionType.CORRECTIVE,
            description: 'Replace belt set on AHU-07 and align pulleys',
            ownerId: users.ravi,
            dueDate: at('2025-11-18T12:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2025-11-18T11:20:00'),
          },
          {
            type: ActionType.PREVENTIVE,
            description: 'Add a 2-yearly belt replacement to the AHU-07 task list',
            successCriterion: 'Task visible in AHU-07 PM schedule',
            ownerId: users.daniel,
            dueDate: at('2025-12-05T17:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2025-12-01T10:00:00'),
          },
        ],
      },
      reviews: {
        create: [
          { reviewerId: users.priya, decision: ReviewDecision.APPROVED, comments: 'Approved.' },
        ],
      },
    },
  });

  // RCA-0002: pump seal failure after contractor work.
  await prisma.rca.create({
    data: {
      title: 'CHWP-01 mechanical seal failure after motor change',
      workOrderId: workOrders['WO-1003'],
      ownerId: users.daniel,
      method: RcaMethod.FISHBONE,
      status: RcaStatus.CLOSED,
      problemWhat: 'Mechanical seal on CHWP-01 leaked 5 weeks after motor replacement',
      problemWhere: 'Building A, basement plant room',
      occurredAt: at('2025-12-09T14:00:00'),
      impact: 'Duty pump out of service 6.5 h, standby pump ran without redundancy',
      downtimeMinutes: 390,
      problemStatement:
        'On 9 December 2025, the mechanical seal of CHWP-01 leaked 5 weeks after a contractor replaced the motor. The pump was out of service for 6.5 hours with no standby redundancy.',
      rootCause:
        'Contractor motor replacements are not followed by a required alignment check and handover record.',
      rootCauseCategory: FishboneCategory.METHOD,
      failureModeId: await codeId(FailureCodeType.MODE, 'ELU'),
      failureMechanismId: await codeId(FailureCodeType.MECHANISM, '1.3'),
      failureCauseId: await codeId(FailureCodeType.CAUSE, '2.0'),
      verificationCriteria: 'All contractor rotating equipment work in Q1 has an alignment record',
      verifyBy: at('2026-04-01T09:00:00'),
      verifiedAt: at('2026-04-02T09:00:00'),
      verificationResult: '4 of 4 contractor jobs had alignment records attached.',
      submittedAt: at('2025-12-15T10:00:00'),
      approvedAt: at('2025-12-17T10:00:00'),
      closedAt: at('2026-04-02T09:00:00'),
      fishboneCauses: {
        create: [
          {
            category: FishboneCategory.METHOD,
            description: 'No alignment check required after motor change',
            evidence: 'Contractor scope of work',
            isRootCause: true,
          },
          {
            category: FishboneCategory.MAN,
            description: 'Contractor fitter did not have laser alignment tool',
            evidence: 'Contractor statement',
          },
          {
            category: FishboneCategory.MEASUREMENT,
            description: 'Coupling misaligned 0.6 mm (limit 0.1 mm)',
            evidence: 'Laser alignment report',
          },
        ],
      },
      actions: {
        create: [
          {
            type: ActionType.CORRECTIVE,
            description: 'Replace seal and laser-align CHWP-01',
            ownerId: users.ravi,
            dueDate: at('2025-12-10T17:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2025-12-10T15:00:00'),
          },
          {
            type: ActionType.PREVENTIVE,
            description:
              'Add alignment record as mandatory handover item in contractor permit-to-work for rotating equipment',
            successCriterion: 'Permit form updated and used',
            ownerId: users.elena,
            dueDate: at('2026-01-15T17:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2026-01-10T10:00:00'),
          },
        ],
      },
      reviews: {
        create: [
          {
            reviewerId: users.james,
            decision: ReviewDecision.APPROVED,
            comments: 'Good process-level root cause.',
          },
        ],
      },
    },
  });

  // RCA-0003: lift entrapment, approved and awaiting verification. One preventive action is overdue.
  await prisma.rca.create({
    data: {
      title: 'LIFT-A1 entrapment from contaminated door light curtain',
      workOrderId: workOrders['WO-1015'],
      ownerId: users.priya,
      method: RcaMethod.FISHBONE,
      status: RcaStatus.APPROVED,
      problemWhat: 'Lift A1 doors failed to open at Level 4, trapping two people',
      problemWhere: 'Building A, lift core, Level 4 landing',
      occurredAt: at('2026-01-14T16:40:00'),
      impact: 'Two staff trapped for 25 minutes; lift out of service 85 minutes',
      peopleAffected: 2,
      downtimeMinutes: 85,
      problemStatement:
        'On 14 January 2026 at 16:40, lift A1 doors failed to open at Level 4, trapping two staff for 25 minutes.',
      rootCause:
        'Fit-out works were approved without a dust-control requirement for lift landings, and lift cleaning frequency is not adjusted during construction.',
      rootCauseCategory: FishboneCategory.ENVIRONMENT,
      failureModeId: await codeId(FailureCodeType.MODE, 'FTF'),
      failureMechanismId: await codeId(FailureCodeType.MECHANISM, '6.2'),
      failureCauseId: await codeId(FailureCodeType.CAUSE, '4.2'),
      verificationCriteria: 'No door faults on lifts near fit-out areas for 3 months',
      verifyBy: daysFromNow(20),
      submittedAt: at('2026-01-20T10:00:00'),
      approvedAt: at('2026-01-22T12:00:00'),
      fishboneCauses: {
        create: [
          {
            category: FishboneCategory.ENVIRONMENT,
            description: 'Construction dust from Level 4 fit-out',
            evidence: 'Dust on light curtain, fit-out permit',
            isRootCause: true,
          },
          {
            category: FishboneCategory.METHOD,
            description: 'Lift cleaning frequency fixed at monthly regardless of works',
            evidence: 'Lift contract schedule',
          },
          {
            category: FishboneCategory.MACHINE,
            description: 'Door operator faults after repeated reopen cycles',
            evidence: 'Lift controller log',
          },
        ],
      },
      actions: {
        create: [
          {
            type: ActionType.CORRECTIVE,
            description: 'Clean light curtain and sill; test 20 door cycles',
            ownerId: users.sara,
            dueDate: at('2026-01-14T19:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2026-01-14T18:10:00'),
          },
          {
            type: ActionType.PREVENTIVE,
            description:
              'Add dust-control and lift-landing protection to the fit-out permit checklist',
            successCriterion: 'Checklist updated and issued to contractors',
            ownerId: users.elena,
            dueDate: daysFromNow(-30),
            status: ActionStatus.IN_PROGRESS,
          },
          {
            type: ActionType.PREVENTIVE,
            description: 'Increase lift door cleaning to weekly while works are active nearby',
            successCriterion: 'Weekly cleaning recorded in lift log',
            ownerId: users.daniel,
            dueDate: daysFromNow(-12),
            status: ActionStatus.OPEN,
          },
        ],
      },
      reviews: {
        create: [
          {
            reviewerId: users.james,
            decision: ReviewDecision.CHANGES_REQUESTED,
            comments:
              'Root cause says "dust". That is the direct cause. What allowed the dust to reach the lift?',
          },
          {
            reviewerId: users.james,
            decision: ReviewDecision.APPROVED,
            comments: 'Process gap now identified. Approved.',
          },
        ],
      },
    },
  });

  // RCA-0004: boiler lockout after third-party work.
  await prisma.rca.create({
    data: {
      title: 'BLR-01 lockout from gas pressure switch out of adjustment',
      workOrderId: workOrders['WO-1028'],
      ownerId: users.daniel,
      method: RcaMethod.FIVE_WHYS,
      status: RcaStatus.CLOSED,
      problemWhat: 'Boiler BLR-01 locked out overnight',
      problemWhere: 'Building B, roof plant',
      occurredAt: at('2026-02-01T23:30:00'),
      impact: 'Building B without heating for 10 hours',
      peopleAffected: 200,
      downtimeMinutes: 600,
      problemStatement:
        'Between 23:30 on 1 February and 10:05 on 2 February 2026, BLR-01 was in lockout, leaving Building B (about 200 staff at opening) without heating for 10 hours.',
      rootCause:
        'Third-party utility work on site is not covered by our management-of-change process, so settings were changed without recommissioning.',
      rootCauseCategory: FishboneCategory.METHOD,
      failureModeId: await codeId(FailureCodeType.MODE, 'FTS'),
      failureMechanismId: await codeId(FailureCodeType.MECHANISM, '5.4'),
      failureCauseId: await codeId(FailureCodeType.CAUSE, '4.2'),
      verificationCriteria:
        'Next 3 third-party jobs on gas systems have a recommissioning sign-off',
      verifyBy: at('2026-08-01T09:00:00'),
      verifiedAt: at('2026-08-03T09:00:00'),
      verificationResult: 'Two utility visits since, both signed off by our technician.',
      submittedAt: at('2026-02-06T10:00:00'),
      approvedAt: at('2026-02-09T10:00:00'),
      closedAt: at('2026-08-03T09:00:00'),
      whySteps: {
        create: [
          {
            position: 1,
            question: 'Why did the boiler lock out?',
            answer: 'The gas pressure switch tripped the burner.',
            evidence: 'Boiler fault history',
          },
          {
            position: 2,
            question: 'Why did the switch trip?',
            answer: 'It was set to 18 mbar instead of 15 mbar.',
            evidence: 'Measured setting vs manufacturer data',
          },
          {
            position: 3,
            question: 'Why was the setting wrong?',
            answer: 'The utility contractor adjusted it during gas meter work.',
            evidence: 'Contractor visit record',
          },
          {
            position: 4,
            question: 'Why was it not checked afterwards?',
            answer: 'Utility work is outside our permit and recommissioning process.',
            evidence: 'Permit-to-work procedure scope',
          },
        ],
      },
      actions: {
        create: [
          {
            type: ActionType.CORRECTIVE,
            description: 'Reset gas pressure switch and recommission BLR-01',
            ownerId: users.sara,
            dueDate: at('2026-02-02T12:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2026-02-02T10:05:00'),
          },
          {
            type: ActionType.PREVENTIVE,
            description: 'Extend management-of-change procedure to third-party utility work',
            successCriterion: 'Procedure revised and briefed',
            ownerId: users.elena,
            dueDate: at('2026-03-15T17:00:00'),
            status: ActionStatus.DONE,
            completedAt: at('2026-03-10T10:00:00'),
          },
        ],
      },
      reviews: {
        create: [
          { reviewerId: users.priya, decision: ReviewDecision.APPROVED, comments: 'Approved.' },
        ],
      },
    },
  });

  // RCA-0005: generator failed to start, draft analysed with a fault tree.
  const generatorRca = await prisma.rca.create({
    data: {
      title: 'GEN-01 failed to start on monthly test',
      workOrderId: workOrders['WO-1061'],
      ownerId: users.priya,
      method: RcaMethod.FAULT_TREE,
      status: RcaStatus.DRAFT,
      problemWhat: 'Emergency generator GEN-01 did not start during the monthly test',
      problemWhere: 'Building A, basement plant room',
      occurredAt: at('2026-06-03T09:00:00'),
      impact:
        'Building A without standby power for 4.5 hours; life-safety systems at risk in a power cut',
      downtimeMinutes: 270,
      timelineEvents: {
        create: [
          {
            occurredAt: at('2026-05-06T09:00:00'),
            description: 'Previous monthly test passed',
            source: 'Generator test log',
          },
          {
            occurredAt: at('2026-05-19T15:00:00'),
            description:
              'Electrical contractor isolated basement distribution board DB-B2 for a circuit addition',
            source: 'Permit-to-work PTW-2231',
          },
          {
            occurredAt: at('2026-06-03T09:00:00'),
            description: 'Monthly test: starter cranked slowly and stopped',
            source: 'Technician notes',
          },
          {
            occurredAt: at('2026-06-03T09:40:00'),
            description: 'Battery 10.9 V; charger supply breaker on DB-B2 found off',
            source: 'Technician notes',
          },
        ],
      },
    },
  });
  const top = await prisma.faultTreeNode.create({
    data: {
      rcaId: generatorRca.id,
      type: FaultTreeNodeType.TOP_EVENT,
      gate: FaultTreeGate.OR,
      label: 'Generator fails to start on demand',
    },
  });
  const battery = await prisma.faultTreeNode.create({
    data: {
      rcaId: generatorRca.id,
      parentId: top.id,
      type: FaultTreeNodeType.INTERMEDIATE,
      gate: FaultTreeGate.AND,
      label: 'Starter battery cannot crank engine',
      evidence: 'Battery 10.9 V at test',
    },
  });
  await prisma.faultTreeNode.createMany({
    data: [
      {
        rcaId: generatorRca.id,
        parentId: top.id,
        type: FaultTreeNodeType.BASIC,
        label: 'No fuel or fuel contamination',
        evidence: 'Day tank 80%, fuel sample clear',
      },
      {
        rcaId: generatorRca.id,
        parentId: battery.id,
        type: FaultTreeNodeType.BASIC,
        label: 'Battery charger without supply',
        evidence: 'Charger breaker on DB-B2 off',
      },
      {
        rcaId: generatorRca.id,
        parentId: battery.id,
        type: FaultTreeNodeType.BASIC,
        label: 'No alarm for charger failure',
        evidence: 'Charger fault not wired to BMS',
      },
    ],
  });

  console.log(
    `Seeded ${USERS.length} users, ${assetSpecs.length} assets, ${workOrderSpecs.length} work orders, 5 RCAs.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
