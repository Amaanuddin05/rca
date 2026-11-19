import { FishboneCategory, RcaDetailDto, RcaMethod } from '../../../core/api';

/** Root cause taken from the analysis, offered before the user has saved one. */
export interface RootCausePrefill {
  rootCause: string;
  /** Set when the analysis gives exactly one 6M category */
  category: FishboneCategory | null;
  /** Where the text came from, shown to the user */
  source: string;
  /** All 6M categories of the marked fishbone root causes, in first-seen order */
  categories: FishboneCategory[];
}

/**
 * The analysis already names the root cause: the last answered why, or the
 * fishbone causes / fault tree events marked as root cause. Returns null when
 * the analysis has nothing to offer yet.
 */
export function rootCauseFromAnalysis(rca: RcaDetailDto): RootCausePrefill | null {
  switch (rca.method) {
    case RcaMethod.FiveWhys: {
      const answered = [...rca.whySteps]
        .sort((a, b) => a.position - b.position)
        .filter((step) => step.answer.trim().length > 0);
      const last = answered.at(-1);
      return last
        ? {
            rootCause: last.answer.trim(),
            category: null,
            source: `the last answer of your 5 Whys (why ${answered.length})`,
            categories: [],
          }
        : null;
    }
    case RcaMethod.Fishbone: {
      const marked = rca.fishboneCauses.filter((cause) => cause.isRootCause);
      if (marked.length === 0) return null;
      const categories = [...new Set(marked.map((cause) => cause.category))];
      return {
        rootCause: marked.map((cause) => cause.description.trim()).join('\n'),
        category: categories.length === 1 ? categories[0] : null,
        source:
          marked.length === 1
            ? 'the fishbone cause marked as root cause'
            : `the ${marked.length} fishbone causes marked as root cause`,
        categories,
      };
    }
    case RcaMethod.FaultTree: {
      const marked = rca.faultTreeNodes.filter((node) => node.isRootCause);
      if (marked.length === 0) return null;
      return {
        rootCause: marked.map((node) => node.label.trim()).join('\n'),
        category: null,
        source:
          marked.length === 1
            ? 'the fault tree event marked as root cause'
            : `the ${marked.length} fault tree events marked as root cause`,
        categories: [],
      };
    }
    default:
      return null;
  }
}
