import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { RcaDetailDto, RcaStatus, RcasService, SavedQualityCheckDto } from '../../core/api';
import { CurrentUserStore } from '../../core/current-user.store';
import { RCA_METHOD, RCA_STATUS } from '../../shared/labels';
import { QualityCheckPanel } from '../../shared/quality-check-panel';
import { RcaReportView } from '../../shared/rca-report-view';
import { ReviewNavigationState } from '../review/review.page';

/**
 * The whole RCA on one page for reading and reviewing, in any status, with an
 * AI verification whose findings are placed in the sections they concern.
 */
@Component({
  selector: 'app-report-page',
  imports: [DatePipe, RouterLink, Button, Skeleton, Tag, QualityCheckPanel, RcaReportView],
  template: `
    @if (rca(); as rca) {
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex items-center gap-2 text-sm text-muted-color">
              <a routerLink="/rcas" class="text-primary no-underline">RCAs</a>
              <i class="pi pi-angle-right"></i>
              <a [routerLink]="['/rcas', rca.id]" class="text-primary no-underline">{{
                rca.number
              }}</a>
              <i class="pi pi-angle-right"></i>
              <span>Report</span>
            </div>
            <h1 class="m-0 text-2xl font-semibold">{{ rca.title }}</h1>
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <p-tag
                [value]="statusLabels[rca.status].label"
                [severity]="statusLabels[rca.status].severity"
              />
              <p-tag [value]="methodLabels[rca.method]" severity="secondary" />
              <span class="text-sm text-muted-color">
                Owner {{ rca.owner.name }} · {{ rca.workOrder.number }} ·
                {{ rca.workOrder.asset.tag }} {{ rca.workOrder.asset.name }} ·
                {{ rca.workOrder.asset.location.building }}, {{ rca.workOrder.asset.location.area }}
                @if (rca.approvedAt) {
                  · approved {{ rca.approvedAt | date: 'd MMM y' }}
                }
              </span>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (rca.status === inReview) {
              <p-button
                label="Open review"
                icon="pi pi-check-square"
                [routerLink]="['/review', rca.id]"
              />
            }
            <p-button
              label="Open workspace"
              icon="pi pi-external-link"
              severity="secondary"
              [outlined]="true"
              [routerLink]="['/rcas', rca.id]"
            />
          </div>
        </div>

        <div class="grid gap-4 xl:grid-cols-[1fr_26rem]">
          <app-rca-report-view
            class="order-2 xl:order-1"
            [rca]="rca"
            [checks]="quality()?.suggestion?.checks ?? []"
          />
          <aside class="order-1 flex flex-col gap-4 xl:order-2">
            <app-quality-check-panel
              [rcaId]="rca.id"
              [allowCopy]="canReview()"
              (checked)="quality.set($event)"
              (copySuggestions)="openReviewWith($event)"
            />
          </aside>
        </div>
      </div>
    } @else {
      <p-skeleton height="30rem" />
    }
  `,
})
export class ReportPage implements OnInit {
  private readonly rcasApi = inject(RcasService);
  private readonly router = inject(Router);
  private readonly currentUser = inject(CurrentUserStore);

  /** Route parameter */
  readonly id = input.required<string>();

  protected readonly statusLabels = RCA_STATUS;
  protected readonly methodLabels = RCA_METHOD;
  protected readonly inReview = RcaStatus.InReview;
  protected readonly rca = signal<RcaDetailDto | null>(null);
  protected readonly quality = signal<SavedQualityCheckDto | null>(null);

  /** The AI's fixes can go into review comments when this viewer may review the RCA */
  protected readonly canReview = computed(() => {
    const rca = this.rca();
    return (
      rca?.status === RcaStatus.InReview &&
      this.currentUser.canReview() &&
      this.currentUser.user()?.id !== rca.owner.id
    );
  });

  ngOnInit(): void {
    this.rcasApi.getRca({ id: this.id() }).subscribe({
      next: (rca) => this.rca.set(rca),
      error: () => undefined,
    });
  }

  protected openReviewWith(comments: string): void {
    const state: ReviewNavigationState = { comments };
    void this.router.navigate(['/review', this.id()], { state });
  }
}
