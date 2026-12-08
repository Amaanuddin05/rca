import { Injectable } from '@nestjs/common';
import { RcaStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { RcaDetailDto } from '../rca/dto/rca.dto';

export interface SimilarCaseCandidate {
  id: string;
  sequence: number;
  title: string;
  status: RcaStatus;
  assetId: string;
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

export interface RcaSearchOptions {
  /** The RCA being analysed; never returned */
  excludeRcaId: string;
  /** RCAs on this equipment class rank higher */
  assetClassId: string;
  /** Return only RCAs on the same equipment class */
  sameClassOnly?: boolean;
  limit?: number;
}

/**
 * Finds earlier RCAs with PostgreSQL full-text search. Every word of the
 * search text becomes an OR term, ranked against the generated search vector.
 * RCAs on the same equipment class get a small boost and are always included.
 */
@Injectable()
export class SimilarCasesService {
  constructor(private readonly prisma: PrismaService) {}

  findCandidates(rca: RcaDetailDto, limit = 5): Promise<SimilarCaseCandidate[]> {
    return this.search(buildSimilarSearchText(rca), {
      excludeRcaId: rca.id,
      assetClassId: rca.workOrder.asset.assetClass.id,
      limit,
    });
  }

  search(searchText: string, options: RcaSearchOptions): Promise<SimilarCaseCandidate[]> {
    const { excludeRcaId, assetClassId, sameClassOnly = false, limit = 5 } = options;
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
      SELECT r.id, r.sequence, r.title, r.status, a.id AS "assetId", a.tag AS "assetTag",
             ac.name AS "assetClass", r."problemStatement", r."rootCause",
             (ts_rank(r."searchVector", query.q)
               + CASE WHEN a."assetClassId" = ${assetClassId}::uuid THEN 0.2 ELSE 0 END)::float8 AS rank
      FROM "Rca" r
      JOIN "WorkOrder" wo ON wo.id = r."workOrderId"
      JOIN "Asset" a ON a.id = wo."assetId"
      JOIN "AssetClass" ac ON ac.id = a."assetClassId"
      CROSS JOIN query
      WHERE r.id <> ${excludeRcaId}::uuid
        AND (${sameClassOnly} = false OR a."assetClassId" = ${assetClassId}::uuid)
        AND (r."searchVector" @@ query.q OR a."assetClassId" = ${assetClassId}::uuid)
      ORDER BY rank DESC
      LIMIT ${limit}`;
  }
}
