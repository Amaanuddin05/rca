import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { FileUpload, FileUploadHandlerEvent } from 'primeng/fileupload';
import { InputText } from 'primeng/inputtext';
import { Timeline } from 'primeng/timeline';
import { catchError, finalize, of } from 'rxjs';
import {
  AttachmentDto,
  RcaAnalysisService,
  RcaAttachmentsService,
  TimelineEventDto,
} from '../../../core/api';
import {
  formatFileSize,
  injectAttachmentUrl,
  isImageAttachment,
} from '../../../shared/attachments';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

/** File extensions offered in the file picker for each accepted type */
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg,.jpeg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

/** Step 2: evidence and timeline of events, with photos and PDFs stored in Cloudflare R2. */
@Component({
  selector: 'app-timeline-section',
  imports: [FieldHelp, DatePipe, FormsModule, Button, DatePicker, FileUpload, InputText, Timeline],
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
                  @if (event.attachments.length > 0) {
                    <ul class="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
                      @for (file of event.attachments; track file.id) {
                        <li
                          class="flex items-center gap-2 rounded-border border border-surface-200 p-1 pr-2 dark:border-surface-700"
                        >
                          <a
                            [href]="contentUrl(file)"
                            target="_blank"
                            rel="noopener"
                            class="flex items-center gap-2 text-color no-underline"
                            [attr.aria-label]="'Open ' + file.fileName"
                          >
                            @if (isImage(file)) {
                              <img
                                [src]="contentUrl(file)"
                                [alt]="file.fileName"
                                loading="lazy"
                                class="size-12 rounded-border object-cover"
                              />
                            } @else {
                              <i class="pi pi-file-pdf text-2xl text-red-500"></i>
                            }
                            <span class="flex flex-col">
                              <span class="max-w-40 truncate text-sm">{{ file.fileName }}</span>
                              <small class="text-muted-color">{{ fileSize(file.sizeBytes) }}</small>
                            </span>
                          </a>
                          @if (store.editable()) {
                            <p-button
                              icon="pi pi-times"
                              severity="secondary"
                              [text]="true"
                              [rounded]="true"
                              size="small"
                              [ariaLabel]="'Remove ' + file.fileName"
                              (onClick)="removeFile(event, file)"
                            />
                          }
                        </li>
                      }
                    </ul>
                  }
                  @if (store.editable() && uploadsEnabled()) {
                    <p-fileupload
                      #picker
                      mode="basic"
                      name="file"
                      [auto]="true"
                      [customUpload]="true"
                      [accept]="accept()"
                      chooseLabel="Attach photo or PDF"
                      chooseIcon="pi pi-paperclip"
                      [chooseButtonProps]="{ size: 'small', severity: 'secondary', text: true }"
                      [disabled]="uploadingFor() !== null"
                      (uploadHandler)="upload(event, $event, picker)"
                      class="mt-1"
                    />
                    @if (uploadingFor() === event.id) {
                      <small class="text-muted-color"
                        ><i class="pi pi-spin pi-spinner"></i> Uploading…</small
                      >
                    }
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
            <label for="event-time" class="text-sm font-medium"
              >When <app-field-help topic="eventTime"
            /></label>
            <p-datepicker
              inputId="event-time"
              [showTime]="true"
              hourFormat="24"
              dateFormat="d M yy"
              [(ngModel)]="occurredAt"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label for="event-description" class="text-sm font-medium"
              >What happened <app-field-help topic="eventDescription"
            /></label>
            <input pInputText id="event-description" [(ngModel)]="description" />
          </div>
          <div class="flex flex-col gap-1">
            <label for="event-source" class="text-sm font-medium"
              >Evidence source <app-field-help topic="eventSource"
            /></label>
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
  private readonly attachmentsApi = inject(RcaAttachmentsService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  protected readonly contentUrl = injectAttachmentUrl();
  protected readonly isImage = isImageAttachment;
  protected readonly fileSize = formatFileSize;

  /** Upload limits from the server; null while loading or when the call fails */
  private readonly attachmentStatus = toSignal(
    this.attachmentsApi.attachmentStatus().pipe(catchError(() => of(null))),
    { initialValue: null },
  );
  protected readonly uploadsEnabled = computed(() => this.attachmentStatus()?.enabled ?? false);
  protected readonly accept = computed(() =>
    (this.attachmentStatus()?.allowedTypes ?? []).map((type) => EXTENSIONS[type] ?? type).join(','),
  );
  protected readonly uploadingFor = signal<string | null>(null);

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

  protected upload(
    event: TimelineEventDto,
    selection: FileUploadHandlerEvent,
    picker: FileUpload,
  ): void {
    const file = selection.files[0];
    picker.clear();
    const status = this.attachmentStatus();
    if (!file || !status) return;
    if (file.size > status.maxBytes) {
      this.messages.add({
        severity: 'warn',
        summary: 'File too large',
        detail: `${file.name} is ${this.fileSize(file.size)}. Files can be up to ${this.fileSize(status.maxBytes)}.`,
      });
      return;
    }
    this.uploadingFor.set(event.id);
    this.store
      .save(
        this.attachmentsApi.uploadAttachment({
          id: this.store.requireId(),
          eventId: event.id,
          file,
        }),
        'File attached',
      )
      .pipe(finalize(() => this.uploadingFor.set(null)))
      .subscribe();
  }

  protected removeFile(event: TimelineEventDto, file: AttachmentDto): void {
    this.confirmation.confirm({
      message: `Remove "${file.fileName}" from this event? The file is deleted from storage.`,
      header: 'Remove file',
      icon: 'pi pi-trash',
      acceptButtonProps: { label: 'Remove', severity: 'danger' },
      rejectButtonProps: { label: 'Cancel', severity: 'secondary', text: true },
      accept: () =>
        this.store
          .save(
            this.attachmentsApi.deleteAttachment({
              id: this.store.requireId(),
              eventId: event.id,
              attachmentId: file.id,
            }),
            'File removed',
          )
          .subscribe(),
    });
  }

  protected remove(event: TimelineEventDto): void {
    const files = event.attachments.length;
    this.confirmation.confirm({
      message:
        files > 0
          ? `Delete "${event.description}" and its ${files} file(s)?`
          : `Delete "${event.description}"?`,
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
