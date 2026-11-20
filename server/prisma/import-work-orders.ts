/**
 * Adds or updates work orders from a JSON file, for demos and testing.
 *
 *   npm run work-orders:import -- prisma/work-orders.example.json
 *
 * Work orders are matched by number, so running the same file again updates
 * them instead of adding copies. The whole file is checked first; if any row
 * is wrong nothing is written. `prisma db seed` removes these work orders again.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { PrismaClient, WorkOrderPriority, WorkOrderStatus } from '../src/generated/prisma/client';

const dateTime = z.iso.datetime({ offset: true });

const workOrderSchema = z
  .object({
    number: z.string().regex(/^WO-\d+$/, 'use the form WO-1234'),
    title: z.string().min(1),
    description: z.string().min(1),
    assetTag: z.string().min(1),
    priority: z.enum(WorkOrderPriority),
    status: z.enum(WorkOrderStatus),
    technician: z.string().min(1).optional(),
    technicianNotes: z.string().min(1).optional(),
    reportedAt: dateTime,
    startedAt: dateTime.optional(),
    completedAt: dateTime.optional(),
    downtimeMinutes: z.number().int().min(0).optional(),
  })
  .strict()
  .superRefine((row, ctx) => {
    const done = row.status === WorkOrderStatus.COMPLETED || row.status === WorkOrderStatus.CLOSED;
    if (done && !row.completedAt) {
      ctx.addIssue({ code: 'custom', message: `status ${row.status} needs completedAt` });
    }
    if (!done && row.completedAt) {
      ctx.addIssue({ code: 'custom', message: `status ${row.status} cannot have completedAt` });
    }
    if (row.status === WorkOrderStatus.OPEN && row.startedAt) {
      ctx.addIssue({ code: 'custom', message: 'status OPEN cannot have startedAt' });
    }
    const order = [row.reportedAt, row.startedAt, row.completedAt].filter(Boolean) as string[];
    if (order.some((time, i) => i > 0 && Date.parse(time) < Date.parse(order[i - 1]))) {
      ctx.addIssue({
        code: 'custom',
        message: 'times must be in order: reportedAt, startedAt, completedAt',
      });
    }
  });

const fileSchema = z.array(workOrderSchema).min(1, 'the file has no work orders');
type WorkOrderRow = z.infer<typeof workOrderSchema>;

function readRows(path: string): WorkOrderRow[] {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${path}: ${(error as Error).message}`);
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) {
    // Rows are counted from 1, as people read the file.
    const lines = parsed.error.issues.map((issue) => {
      const [index, ...field] = issue.path;
      const where =
        typeof index === 'number'
          ? `row ${index + 1}${field.length ? ` (${field.join('.')})` : ''}`
          : 'file';
      return `  ${where}: ${issue.message}`;
    });
    throw new Error(`The file has errors, nothing was written:\n${lines.join('\n')}`);
  }
  const numbers = parsed.data.map((row) => row.number);
  const repeated = numbers.filter((n, i) => numbers.indexOf(n) !== i);
  if (repeated.length > 0) {
    throw new Error(`Each number may appear once. Repeated: ${[...new Set(repeated)].join(', ')}`);
  }
  return parsed.data;
}

async function main(): Promise<void> {
  const path = process.argv[2];
  if (!path) {
    throw new Error(
      'Pass the JSON file, e.g. npm run work-orders:import -- prisma/work-orders.example.json',
    );
  }
  const rows = readRows(resolve(path));

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    // One query each for assets, technicians and existing numbers (no per-row lookups).
    const [assets, technicians, existing] = await Promise.all([
      prisma.asset.findMany({
        where: { tag: { in: rows.map((row) => row.assetTag) } },
        select: { id: true, tag: true },
      }),
      prisma.user.findMany({
        where: { name: { in: rows.flatMap((row) => (row.technician ? [row.technician] : [])) } },
        select: { id: true, name: true },
      }),
      prisma.workOrder.findMany({
        where: { number: { in: rows.map((row) => row.number) } },
        select: { number: true },
      }),
    ]);
    const assetId = new Map(assets.map((asset) => [asset.tag, asset.id]));
    const technicianId = new Map(technicians.map((user) => [user.name, user.id]));

    const problems = rows.flatMap((row) => [
      ...(assetId.has(row.assetTag) ? [] : [`  ${row.number}: no asset with tag ${row.assetTag}`]),
      ...(row.technician && !technicianId.has(row.technician)
        ? [`  ${row.number}: no user named ${row.technician}`]
        : []),
    ]);
    if (problems.length > 0) {
      throw new Error(`The file has errors, nothing was written:\n${problems.join('\n')}`);
    }

    await prisma.$transaction(
      rows.map((row) => {
        const data = {
          title: row.title,
          description: row.description,
          assetId: assetId.get(row.assetTag)!,
          priority: row.priority,
          status: row.status,
          technicianId: row.technician ? technicianId.get(row.technician)! : null,
          technicianNotes: row.technicianNotes ?? null,
          reportedAt: new Date(row.reportedAt),
          startedAt: row.startedAt ? new Date(row.startedAt) : null,
          completedAt: row.completedAt ? new Date(row.completedAt) : null,
          downtimeMinutes: row.downtimeMinutes ?? null,
        };
        return prisma.workOrder.upsert({
          where: { number: row.number },
          create: { number: row.number, ...data },
          update: data,
        });
      }),
    );

    const known = new Set(existing.map((row) => row.number));
    for (const row of rows) {
      console.log(`${known.has(row.number) ? 'Updated' : 'Added'}   ${row.number}  ${row.title}`);
    }
    console.log(`Done: ${rows.length} work order(s).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
