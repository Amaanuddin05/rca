import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { Tag } from 'primeng/tag';
import { RcaStatus, RcaWorkflowService } from '../../../core/api';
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

/** Main page: one RCA from problem description to verification. */
@Component({
  selector: 'app-rca-workspace-page',
  imports: [
    DatePipe,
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
  protected readonly activeTab = signal<string | number | undefined>('problem');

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
}
