import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { ProgressBar } from 'primeng/progressbar';
import { Tag } from 'primeng/tag';
import { AiAssistantService, AiService, SavedQualityCheckDto } from '../core/api';
import { AiButton } from './ai-button';
import { QUALITY_CRITERION, QUALITY_RESULT } from './labels';

/**
 * AI verification of a whole RCA (quality check on the reasoning model). Shows
 * the last saved check on load, so reopening the page costs no new AI call.
 */
@Component({
  selector: 'app-quality-check-panel',
  imports: [DatePipe, Button, Card, ProgressBar, Tag, AiButton],
  template: `
    <p-card>
      <ng-template #title>
        <div class="flex items-center justify-between gap-2">
          <span>AI verify</span>
          <app-ai-button
            [label]="check() ? 'Run again' : 'Run check'"
            [loading]="checking()"
            (ask)="run()"
          />
        </div>
      </ng-template>
      <ng-template #subtitle>
        Checks the whole RCA against the RCA rules and ISO 9001 10.2. Findings also appear in the
        section they are about.
      </ng-template>
      @if (checking()) {
        <p-progressbar mode="indeterminate" class="h-1" />
      }
      @if (check(); as check) {
        <div class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center gap-3">
            <span class="text-3xl font-semibold">{{ check.suggestion.score }}</span>
            <p-tag
              [value]="
                check.suggestion.verdict === 'READY_FOR_APPROVAL'
                  ? 'Ready for approval'
                  : 'Needs work'
              "
              [severity]="check.suggestion.verdict === 'READY_FOR_APPROVAL' ? 'success' : 'warn'"
            />
            <small class="ml-auto text-muted-color"
              >Checked {{ check.checkedAt | date: 'd MMM, HH:mm' }}</small
            >
          </div>
          <ul class="m-0 flex list-none flex-col gap-2 p-0">
            @for (item of check.suggestion.checks; track item.criterion) {
              <li class="flex items-start gap-2">
                <p-tag
                  [icon]="results[item.result].icon"
                  [severity]="results[item.result].severity"
                  [value]="item.result"
                />
                <div>
                  <div class="text-sm font-medium">{{ criteria[item.criterion] }}</div>
                  <div class="text-sm text-muted-color">{{ item.comment }}</div>
                </div>
              </li>
            }
          </ul>
          @if (check.suggestion.suggestions.length) {
            <div>
              <div class="text-sm font-semibold">What to fix</div>
              <ul class="m-0 pl-4 text-sm">
                @for (suggestion of check.suggestion.suggestions; track suggestion) {
                  <li>{{ suggestion }}</li>
                }
              </ul>
              @if (allowCopy()) {
                <p-button
                  label="Copy into review comments"
                  icon="pi pi-copy"
                  size="small"
                  [text]="true"
                  (onClick)="copy(check)"
                />
              }
            </div>
          }
          <small class="text-muted-color"
            >{{ check.suggestion.model }} · advice only. The reviewer makes the decision.</small
          >
        </div>
      } @else if (!checking()) {
        <p class="m-0 text-sm text-muted-color">Not checked yet.</p>
      }
    </p-card>
  `,
})
export class QualityCheckPanel implements OnInit {
  private readonly assistApi = inject(AiAssistantService);
  private readonly aiApi = inject(AiService);

  readonly rcaId = input.required<string>();
  /** Show "Copy into review comments" (the viewer can review this RCA) */
  readonly allowCopy = input(false);
  /** The check now on screen, loaded or new */
  readonly checked = output<SavedQualityCheckDto>();
  /** A new check was run on this visit (its interaction id) */
  readonly ran = output<string>();
  /** The AI's fixes as a bullet list, for the reviewer's comments */
  readonly copySuggestions = output<string>();

  protected readonly criteria = QUALITY_CRITERION;
  protected readonly results = QUALITY_RESULT;
  protected readonly check = signal<SavedQualityCheckDto | null>(null);
  protected readonly checking = signal(false);

  ngOnInit(): void {
    this.aiApi.latestQualityCheck({ id: this.rcaId() }).subscribe({
      next: ({ latest }) => {
        if (latest && !this.check()) {
          this.show(latest);
        }
      },
      error: () => undefined,
    });
  }

  protected run(): void {
    this.checking.set(true);
    this.assistApi.runQualityCheck({ id: this.rcaId() }).subscribe({
      next: ({ interactionId, suggestion }) => {
        this.show({ interactionId, suggestion, checkedAt: new Date().toISOString() });
        this.ran.emit(interactionId);
        this.checking.set(false);
      },
      error: () => this.checking.set(false),
    });
  }

  protected copy(check: SavedQualityCheckDto): void {
    this.copySuggestions.emit(check.suggestion.suggestions.map((text) => `- ${text}`).join('\n'));
  }

  private show(check: SavedQualityCheckDto): void {
    this.check.set(check);
    this.checked.emit(check);
  }
}
