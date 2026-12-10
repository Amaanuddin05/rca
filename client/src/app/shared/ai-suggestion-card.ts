import { Component, input, output } from '@angular/core';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Tag } from 'primeng/tag';
import { AiSourceDto } from '../core/api';
import { AiSources } from './ai-sources';

/**
 * Frame for every AI suggestion. The projected content is an editable form;
 * nothing is saved until the user presses Accept.
 */
@Component({
  selector: 'app-ai-suggestion-card',
  imports: [Card, Button, Tag, AiSources],
  template: `
    <p-card class="border border-primary">
      <ng-template #title>
        <div class="flex flex-wrap items-center gap-2">
          <i class="pi pi-sparkles text-primary"></i>
          <span>{{ heading() }}</span>
          <p-tag value="AI suggestion – review before accepting" severity="info" />
        </div>
      </ng-template>
      <div class="flex flex-col gap-4">
        <ng-content />
        <app-ai-sources [sources]="sources()" />
      </div>
      <ng-template #footer>
        <div class="flex flex-wrap justify-end gap-2">
          @if (showDiscard()) {
            <p-button
              label="Discard"
              icon="pi pi-times"
              severity="secondary"
              [text]="true"
              (onClick)="discard.emit()"
            />
          }
          <p-button
            [label]="acceptLabel()"
            icon="pi pi-check"
            [loading]="saving()"
            (onClick)="accept.emit()"
          />
        </div>
      </ng-template>
    </p-card>
  `,
})
export class AiSuggestionCard {
  readonly heading = input.required<string>();
  readonly acceptLabel = input('Accept');
  readonly saving = input(false);
  /** Earlier work orders and RCAs the suggestion relies on */
  readonly sources = input<AiSourceDto[]>([]);
  /** Hidden when accepting changes nothing, so a single OK is enough */
  readonly showDiscard = input(true);
  readonly accept = output<void>();
  readonly discard = output<void>();
}
