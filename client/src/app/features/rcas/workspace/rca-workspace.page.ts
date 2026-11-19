import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { ActionStatus, RcaStatus, RcaStep, RcaWorkflowService } from '../../../core/api';
import { CurrentUserStore } from '../../../core/current-user.store';
import { PRIORITY, RCA_METHOD, RCA_STATUS } from '../../../shared/labels';
import { ActionsSection } from './actions-section';
import { AiLogSection } from './ai-log-section';
import { AnalysisSection } from './analysis-section';
import { ProblemSection } from './problem-section';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { RootCauseSection } from './root-cause-section';
import { TimelineSection } from './timeline-section';
import { VerificationSection } from './verification-section';

/** Workspace tab for each RCA step, as labelled in the tab bar */
const STEP_TABS: { step: RcaStep; tab: string; label: string }[] = [
  { step: RcaStep.Problem, tab: 'problem', label: '1. Problem' },
  { step: RcaStep.Analysis, tab: 'analysis', label: '2. Analysis' },
  { step: RcaStep.RootCause, tab: 'root-cause', label: '3. Root cause' },
  { step: RcaStep.Actions, tab: 'actions', label: '4. Actions' },
  { step: RcaStep.Verification, tab: 'verification', label: '5. Verification' },
];

/** Main page: one RCA from problem description to verification. */
@Component({
  selector: 'app-rca-workspace-page',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    Button,
    Message,
    Skeleton,
    Tag,
    Tabs,
    TabList,
    Tab,
    TabPanels,
    TabPanel,
    ProblemSection,
    TimelineSection,
    AnalysisSection,
    RootCauseSection,
    ActionsSection,
    VerificationSection,
    AiLogSection,
  ],
  providers: [RcaWorkspaceStore],
  templateUrl: './rca-workspace.page.html',
})
export class RcaWorkspacePage implements OnInit {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly workflowApi = inject(RcaWorkflowService);
  private readonly currentUser = inject(CurrentUserStore);

  /** Route parameter */
  readonly id = input.required<string>();

  protected readonly statusLabels = RCA_STATUS;
  protected readonly methodLabels = RCA_METHOD;
  protected readonly priorityLabels = PRIORITY;
  protected readonly inReview = RcaStatus.InReview;
  protected readonly approved = RcaStatus.Approved;
  protected readonly activeTab = signal<string | number | undefined>('problem');

  /**
   * What still blocks closing an approved RCA. The server checks the same
   * rules; this list only tells the user what to do first.
   */
  protected readonly closeIssues = computed(() => {
    const rca = this.store.rca();
    if (!rca || rca.status !== RcaStatus.Approved) {
      return [];
    }
    const issues: string[] = [];
    const open = rca.actions.filter(
      (action) => action.status === ActionStatus.Open || action.status === ActionStatus.InProgress,
    ).length;
    if (open > 0) {
      issues.push(`Finish or cancel the ${open} open action(s) on the Actions tab.`);
    }
    if (!rca.verifiedAt || !rca.verificationResult?.trim()) {
      issues.push('Record the verification date and result on the Verification tab.');
    }
    if (!this.currentUser.canReview()) {
      issues.push('Switch to a reviewer or manager to close the RCA.');
    }
    return issues;
  });

  /** Submit checklist grouped by workspace tab, in tab order */
  protected readonly readinessGroups = computed(() => {
    const issues = this.store.rca()?.readiness.issues ?? [];
    return STEP_TABS.map((step) => ({
      ...step,
      messages: issues.filter((issue) => issue.step === step.step).map((issue) => issue.message),
    })).filter((group) => group.messages.length > 0);
  });

  protected readonly steps = RcaStep;

  /** Bar shown at the end of a tab once its checks pass */
  protected readonly nextSteps = {
    analysis: {
      message:
        "Your analysis meets the minimum. Keep digging, or move on when you're confident in the cause.",
      label: 'Continue to 3. Root cause',
      tab: 'root-cause',
    },
    rootCause: {
      message:
        'The root cause is recorded and coded. Next, plan how to fix it and stop it coming back.',
      label: 'Continue to 4. Actions',
      tab: 'actions',
    },
    actions: {
      message:
        "You have a corrective and a preventive action. Add more if needed, or move on to plan how you'll check they worked.",
      label: 'Continue to 5. Verification',
      tab: 'verification',
    },
  };

  /** The step meets its submit checks, so the page offers to move on to the next tab */
  protected stepDone(step: RcaStep): boolean {
    const rca = this.store.rca();
    return (
      !!rca && this.store.editable() && !rca.readiness.issues.some((issue) => issue.step === step)
    );
  }

  ngOnInit(): void {
    this.store.load(this.id());
  }

  protected submit(): void {
    this.store
      .save(
        this.workflowApi.submitRca({
          id: this.store.requireId(),
          submitRcaDto: { actorId: this.currentUser.requireUserId() },
        }),
        'Submitted for review',
      )
      .subscribe();
  }

  /** Closes an approved RCA once its actions are done and their effect is verified. */
  protected close(): void {
    this.store
      .save(
        this.workflowApi.closeRca({
          id: this.store.requireId(),
          closeRcaDto: { actorId: this.currentUser.requireUserId() },
        }),
        'RCA closed',
      )
      .subscribe();
  }
}
