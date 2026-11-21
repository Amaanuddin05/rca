import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Card } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { QualityCheckItemDto, QualityCriterion, RcaDetailDto, RcaStatus } from '../core/api';
import { injectAttachmentUrl } from './attachments';
import { formatFaultTree } from './fault-tree-text';
import {
  ACTION_STATUS,
  ACTION_TYPE,
  FISHBONE_CATEGORY,
  QUALITY_CRITERION,
  QUALITY_RESULT,
  RCA_METHOD,
  lookup,
} from './labels';

export type ReportSection = 'problem' | 'analysis' | 'rootCause' | 'actions' | 'verification';

/** Which report section each AI quality criterion is about */
const CRITERION_SECTION: Record<QualityCriterion, ReportSection> = {
  PROBLEM_DEFINED: 'problem',
  EVIDENCE_BACKED: 'analysis',
  CAUSAL_LOGIC: 'analysis',
  PROCESS_NOT_PERSON: 'rootCause',
  CODES_CONSISTENT: 'rootCause',
  PREVENTIVE_PER_ROOT_CAUSE: 'actions',
  ACTIONS_SMART: 'actions',
  VERIFICATION_DEFINED: 'verification',
};

/** AI quality check findings shown at the top of the section they concern */
@Component({
  selector: 'app-ai-section-notes',
  imports: [Tag],
  template: `
    @if (items().length) {
      <ul
        class="m-0 mb-3 flex list-none flex-col gap-2 rounded-border bg-surface-50 p-3 dark:bg-surface-800"
        aria-label="AI quality check for this section"
      >
        @for (check of items(); track check.criterion) {
          <li class="flex items-start gap-2">
            <p-tag
              [icon]="results[check.result].icon"
              [severity]="results[check.result].severity"
              [value]="check.result"
            />
            <div class="text-sm">
              <span class="font-medium">{{ criteria[check.criterion] }}.</span>
              <span class="text-muted-color"> {{ check.comment }}</span>
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class AiSectionNotes {
  readonly items = input.required<QualityCheckItemDto[]>();
  protected readonly criteria = QUALITY_CRITERION;
  protected readonly results = QUALITY_RESULT;
}

/**
 * The whole RCA read-only, section by section. When AI quality check results
 * are passed in, each finding is shown inside the section it is about.
 */
@Component({
  selector: 'app-rca-report-view',
  imports: [DatePipe, AiSectionNotes, Card, TableModule, Tag],
  templateUrl: './rca-report-view.html',
})
export class RcaReportView {
  readonly rca = input.required<RcaDetailDto>();
  /** AI quality check findings to show in place; empty when there is no check */
  readonly checks = input<QualityCheckItemDto[]>([]);

  protected readonly attachmentUrl = injectAttachmentUrl();
  protected readonly lookup = lookup;
  protected readonly methodLabels = RCA_METHOD;
  protected readonly categoryLabels = FISHBONE_CATEGORY;
  protected readonly actionTypes = ACTION_TYPE;
  protected readonly actionStatuses = ACTION_STATUS;
  /** Tailwind indentation per fault tree depth */
  private readonly indent = ['pl-0', 'pl-6', 'pl-12', 'pl-18', 'pl-24'];

  protected readonly faultTree = computed(() => formatFaultTree(this.rca().faultTreeNodes));
  /** Past approval, so a missing verification result is overdue rather than not yet possible */
  protected readonly approved = computed(
    () => this.rca().status === RcaStatus.Approved || this.rca().status === RcaStatus.Closed,
  );
  protected readonly notes = computed(() => {
    const bySection: Record<ReportSection, QualityCheckItemDto[]> = {
      problem: [],
      analysis: [],
      rootCause: [],
      actions: [],
      verification: [],
    };
    for (const check of this.checks()) {
      bySection[CRITERION_SECTION[check.criterion]].push(check);
    }
    return bySection;
  });

  protected indentFor(depth: number): string {
    return this.indent[Math.min(depth, this.indent.length - 1)];
  }
}
