import { Injectable } from '@nestjs/common';
import { RcaStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { RcaDetailDto } from '../rca/dto/rca.dto';

export interface SimilarCaseCandidate {
  id: string;
  sequence: number;
  title: string;
  status: RcaStatus;
  assetTag: string;
  assetClass: string;
  problemStatement: string | null;
  rootCause: string | null;
  rank: number;
}

/** Text used to search for earlier RCAs. Weighted towards what failed and why. */
export function buildSimilarSearchText(rca: RcaDetailDto): string {
  return [
    rca.title,
    rca.problemWhat,
    rca.problemStatement,
    rca.rootCause,
    rca.workOrder.technicianNotes,
    rca.workOrder.asset.assetClass.name,
  ]
    .filter((part): part is string => !!part?.trim())
    .join(' ');
}

/**
 * Finds candidate RCAs with PostgreSQL full-text search. Every word of the
 * current case becomes an OR term, ranked against the generated search vector.
 * RCAs on the same equipment class get a small boost.
 */
@Injectable()
export class SimilarCasesService {
  constructor(private readonly prisma: PrismaService) {}

  async findCandidates(rca: RcaDetailDto, limit = 5): Promise<SimilarCaseCandidate[]> {
    const searchText = buildSimilarSearchText(rca);
    const assetClassId = rca.workOrder.asset.assetClass.id;
    return this.prisma.$queryRaw<SimilarCaseCandidate[]>`
      WITH query AS (
        SELECT to_tsquery(
          'simple',
          coalesce(nullif(array_to_string(array(
            SELECT quote_literal(lexeme)
            FROM unnest(tsvector_to_array(to_tsvector('english', ${searchText}))) AS lexeme
          ), ' | '), ''), 'nothing_to_match')
        ) AS q
      )
      SELECT r.id, r.sequence, r.title, r.status, a.tag AS "assetTag", ac.name AS "assetClass",
             r."problemStatement", r."rootCause",
             (ts_rank(r."searchVector", query.q)
               + CASE WHEN a."assetClassId" = ${assetClassId}::uuid THEN 0.2 ELSE 0 END)::float8 AS rank
      FROM "Rca" r
      JOIN "WorkOrder" wo ON wo.id = r."workOrderId"
      JOIN "Asset" a ON a.id = wo."assetId"
      JOIN "AssetClass" ac ON ac.id = a."assetClassId"
      CROSS JOIN query
      WHERE r.id <> ${rca.id}::uuid
        AND (r."searchVector" @@ query.q OR a."assetClassId" = ${assetClassId}::uuid)
      ORDER BY rank DESC
      LIMIT ${limit}`;
  }
}
