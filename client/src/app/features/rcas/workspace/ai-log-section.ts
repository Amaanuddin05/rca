import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { AiInteractionDto, AiOutcome, AiService } from '../../../core/api';
import { Severity, lookup } from '../../../shared/labels';

const OUTCOME: Record<AiOutcome, { label: string; severity: Severity }> = {
  PENDING: { label: 'Pending', severity: 'secondary' },
  ACCEPTED: { label: 'Accepted', severity: 'success' },
  REJECTED: { label: 'Rejected', severity: 'warn' },
  FAILED: { label: 'Failed', severity: 'danger' },
};

/** Audit trail of every AI request for this RCA: prompt version, model, tokens, decision. */
@Component({
  selector: 'app-ai-log-section',
  imports: [DatePipe, DecimalPipe, TableModule, Tag],
  template: `
    <div class="flex flex-col gap-3">
      <div>
        <h2 class="m-0 text-lg font-semibold">AI audit trail</h2>
        <p class="m-0 text-sm text-muted-color">
          Every suggestion is logged with prompt version, model and tokens, the earlier records the
          assistant looked up, and whether it was accepted, edited or rejected.
        </p>
      </div>
      <p-table [value]="interactions()" [loading]="loading()" size="small">
        <ng-template #header>
          <tr>
            <th>When</th>
            <th>Step</th>
            <th>Prompt</th>
            <th>Model</th>
            <th>Tokens in / out / cached</th>
            <th>Latency</th>
            <th>Outcome</th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td class="whitespace-nowrap">{{ row.createdAt | date: 'd MMM, HH:mm' }}</td>
            <td>
              {{ row.feature }}
              @for (item of row.lookups; track $index) {
                <div class="text-sm text-muted-color">
                  <i class="pi pi-search" aria-hidden="true"></i> {{ item.text }}
                </div>
              }
            </td>
            <td class="font-mono text-sm">{{ row.promptVersion }}</td>
            <td class="font-mono text-sm">{{ row.model }}</td>
            <td class="whitespace-nowrap">
              {{ row.inputTokens ?? '–' }} / {{ row.outputTokens ?? '–' }} /
              {{ row.cacheReadTokens ?? '–' }}
            </td>
            <td class="whitespace-nowrap">
              {{ row.latencyMs ? (row.latencyMs / 1000 | number: '1.1-1') + ' s' : '–' }}
            </td>
            <td>
              <p-tag
                [value]="lookup(outcomes, row.outcome).label"
                [severity]="lookup(outcomes, row.outcome).severity"
              />
              @if (row.wasEdited) {
                <p-tag value="Edited" severity="info" class="ml-1" />
              }
              @if (row.errorMessage) {
                <div class="text-sm text-muted-color">{{ row.errorMessage }}</div>
              }
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr>
            <td colspan="7" class="text-center text-muted-color">No AI requests yet.</td>
          </tr>
        </ng-template>
      </p-table>
    </div>
  `,
})
export class AiLogSection implements OnInit {
  private readonly aiApi = inject(AiService);

  readonly rcaId = input.required<string>();
  protected readonly lookup = lookup;
  protected readonly outcomes = OUTCOME;
  protected readonly interactions = signal<AiInteractionDto[]>([]);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    this.aiApi.listInteractions({ id: this.rcaId() }).subscribe({
      next: (rows) => {
        this.interactions.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
