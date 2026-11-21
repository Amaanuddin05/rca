import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Button, ButtonDirective, ButtonIcon, ButtonLabel } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import { catchError, of } from 'rxjs';
import {
  BASE_PATH,
  RcaDetailDto,
  RcaStatus,
  RcasService,
  ReportsService,
  SavedQualityCheckDto,
} from '../../core/api';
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
  imports: [
    DatePipe,
    RouterLink,
    Button,
    ButtonDirective,
    ButtonIcon,
    ButtonLabel,
    Skeleton,
    Tag,
    Tooltip,
    QualityCheckPanel,
    RcaReportView,
  ],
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
            @if (pdfEnabled().pdfEnabled) {
              <a
                pButton
                severity="secondary"
                [href]="pdfUrl(false)"
                download
                pTooltip="A4 PDF of the saved RCA only"
              >
                <i class="pi pi-download" pButtonIcon></i>
                <span pButtonLabel>Download PDF</span>
              </a>
              @if (quality(); as quality) {
                <a
                  pButton
                  severity="help"
                  [outlined]="true"
                  [href]="pdfUrl(true)"
                  download
                  [pTooltip]="
                    'The RCA plus the AI review of ' +
                    (quality.checkedAt | date: 'd MMM, HH:mm') +
                    ' as an appendix'
                  "
                >
                  <i class="pi pi-sparkles" pButtonIcon></i>
                  <span pButtonLabel>PDF with AI review</span>
                </a>
              }
            }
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
  private readonly reportsApi = inject(ReportsService);
  private readonly basePath = inject(BASE_PATH);

  /** Route parameter */
  readonly id = input.required<string>();

  protected readonly statusLabels = RCA_STATUS;
  protected readonly methodLabels = RCA_METHOD;
  protected readonly inReview = RcaStatus.InReview;
  protected readonly rca = signal<RcaDetailDto | null>(null);
  protected readonly quality = signal<SavedQualityCheckDto | null>(null);

  /** PDF download is shown only when the API has a Gotenberg address */
  protected readonly pdfEnabled = toSignal(
    this.reportsApi.reportsStatus().pipe(catchError(() => of({ pdfEnabled: false }))),
    { initialValue: { pdfEnabled: false } },
  );
  /** Plain link: the browser downloads the file the API streams back */
  protected pdfUrl(withAiReview: boolean): string {
    return `${this.basePath}/api/rcas/${this.id()}/report.pdf?aiReview=${withAiReview}`;
  }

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
