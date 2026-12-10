import type {
  InstrumentClaim,
  InstrumentResponse,
  QualityReferenceResponse,
} from "@/lib/api/types";

/** An instrument's claims grouped the way a reader thinks about a course: dimension, then
 *  quality, then the claims about it — in the instrument's own order throughout.
 *
 *  Two sources and one rule each:
 *
 *  - **Where a quality belongs** is the map the instrument version froze at publish
 *    (ADR-0023 §8), never the live vocabulary, so a later edit of the vocabulary cannot move
 *    a published study's claims between dimensions.
 *  - **What to call it** is the live vocabulary, which is only names (`vocabularyNames`).
 *
 *  Pure, so the study page and the documents saved from it group the same way.
 */
export interface ClaimGroup<Row> {
  dimensionId: string | null;
  qualities: { qualityId: string | null; rows: Row[] }[];
}

export function groupByDimension<Row>(
  instrument: InstrumentResponse,
  toRow: (claim: InstrumentClaim, qualityId: string | null) => Row,
): ClaimGroup<Row>[] {
  const groups: ClaimGroup<Row>[] = [];
  for (const claim of instrument.claims) {
    // One quality per claim (ADR-0026), so the first is the only one.
    const qualityId = claim.quality_ids[0] ?? null;
    const dimensionId = qualityId ? (instrument.quality_dimensions[qualityId] ?? null) : null;
    let group = groups.find((g) => g.dimensionId === dimensionId);
    if (!group) {
      group = { dimensionId, qualities: [] };
      groups.push(group);
    }
    let quality = group.qualities.find((q) => q.qualityId === qualityId);
    if (!quality) {
      quality = { qualityId, rows: [] };
      group.qualities.push(quality);
    }
    quality.rows.push(toRow(claim, qualityId));
  }
  return groups;
}

/** The live vocabulary's names for qualities and dimensions, by id. */
export function vocabularyNames(vocabulary: readonly QualityReferenceResponse[] | undefined): {
  quality: Map<string, string>;
  dimension: Map<string, string>;
} {
  const entries = vocabulary ?? [];
  return {
    quality: new Map(entries.map((q) => [q.quality_id, q.quality_name])),
    dimension: new Map(
      entries
        .filter((q) => q.dimension_id)
        .map((q) => [q.dimension_id as string, q.dimension_name ?? (q.dimension_id as string)]),
    ),
  };
}
