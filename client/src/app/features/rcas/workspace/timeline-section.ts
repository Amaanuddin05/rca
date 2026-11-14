import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputText } from 'primeng/inputtext';
import { Timeline } from 'primeng/timeline';
import { RcaAnalysisService, TimelineEventDto } from '../../../core/api';
import { RcaWorkspaceStore } from './rca-workspace.store';

/** Step 2: evidence and timeline of events. */
@Component({
  selector: 'app-timeline-section',
  imports: [DatePipe, FormsModule, Button, DatePicker, InputText, Timeline],
  template: `
    <div class="flex flex-col gap-4">
      <div>
        <h2 class="m-0 text-lg font-semibold">Timeline of events</h2>
        <p class="m-0 text-sm text-muted-color">
          Facts in time order with their source (alarm log, photo, record, interview).
        </p>
      </div>

      @if (store.rca(); as rca) {
        @if (rca.timelineEvents.length === 0) {
          <p class="m-0 text-muted-color">No events yet.</p>
        } @else {
          <p-timeline [value]="rca.timelineEvents" class="w-full">
            <ng-template #opposite let-event>
              <small class="whitespace-nowrap text-muted-color">
                {{ event.occurredAt | date: 'd MMM y, HH:mm' }}
              </small>
            </ng-template>
            <ng-template #content let-event>
              <div class="flex items-start justify-between gap-2 pb-4">
                <div>
                  <div>{{ event.description }}</div>
                  @if (event.source) {
                    <small class="text-muted-color"
                      ><i class="pi pi-paperclip"></i> {{ event.source }}</small
                    >
                  }
                </div>
                @if (store.editable()) {
                  <p-button
                    icon="pi pi-trash"
                    severity="danger"
                    [text]="true"
                    [rounded]="true"
                    size="small"
                    ariaLabel="Delete event"
                    (onClick)="remove(event)"
                  />
                }
              </div>
            </ng-template>
          </p-timeline>
        }
      }

      @if (store.editable()) {
        <div class="grid items-end gap-3 md:grid-cols-[14rem_1fr_14rem_auto]">
          <div class="flex flex-col gap-1">
            <label for="event-time" class="text-sm font-medium">When</label>
            <p-datepicker
              inputId="event-time"
              [showTime]="true"
              hourFormat="24"
              dateFormat="d M yy"
              [(ngModel)]="occurredAt"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label for="event-description" class="text-sm font-medium">What happened</label>
            <input pInputText id="event-description" [(ngModel)]="description" />
          </div>
          <div class="flex flex-col gap-1">
            <label for="event-source" class="text-sm font-medium">Evidence source</label>
            <input
              pInputText
              id="event-source"
              placeholder="e.g. BMS alarm log"
              [(ngModel)]="source"
            />
          </div>
          <p-button
            label="Add"
            icon="pi pi-plus"
            [disabled]="!occurredAt || !description.trim()"
            [loading]="store.saving()"
            (onClick)="add()"
          />
        </div>
      }
    </div>
  `,
})
export class TimelineSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly analysisApi = inject(RcaAnalysisService);
  private readonly confirmation = inject(ConfirmationService);

  protected occurredAt: Date | null = null;
  protected description = '';
  protected source = '';

  protected add(): void {
    if (!this.occurredAt) return;
    this.store
      .save(
        this.analysisApi.addTimelineEvent({
          id: this.store.requireId(),
          createTimelineEventDto: {
            occurredAt: this.occurredAt.toISOString(),
            description: this.description.trim(),
            source: this.source.trim() || null,
          },
        }),
        'Event added',
      )
      .subscribe(() => {
        this.occurredAt = null;
        this.description = '';
        this.source = '';
      });
  }

  protected remove(event: TimelineEventDto): void {
    this.confirmation.confirm({
      message: `Delete "${event.description}"?`,
      header: 'Delete event',
      icon: 'pi pi-trash',
      acceptButtonProps: { label: 'Delete', severity: 'danger' },
      rejectButtonProps: { label: 'Cancel', severity: 'secondary', text: true },
      accept: () =>
        this.store
          .save(
            this.analysisApi.deleteTimelineEvent({ id: this.store.requireId(), eventId: event.id }),
            'Event deleted',
          )
          .subscribe(),
    });
  }
}
