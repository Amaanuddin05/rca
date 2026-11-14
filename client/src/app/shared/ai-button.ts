import { Component, computed, inject, input, output } from '@angular/core';
import { Button } from 'primeng/button';
import { Tooltip } from 'primeng/tooltip';
import { AiStatusStore } from '../core/ai-status.store';

/** Button that asks the AI assistant for a suggestion. Disabled when AI is off. */
@Component({
  selector: 'app-ai-button',
  imports: [Button, Tooltip],
  template: `
    <span [pTooltip]="tooltip()" tooltipPosition="top">
      <p-button
        [label]="label()"
        icon="pi pi-sparkles"
        severity="help"
        [outlined]="true"
        size="small"
        [loading]="loading()"
        [disabled]="!aiStatus.enabled() || disabled()"
        (onClick)="ask.emit()"
      />
    </span>
  `,
})
export class AiButton {
  protected readonly aiStatus = inject(AiStatusStore);

  readonly label = input.required<string>();
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly ask = output<void>();

  protected readonly tooltip = computed(() =>
    this.aiStatus.enabled() ? '' : 'AI assistant is not configured. You can continue manually.',
  );
}
