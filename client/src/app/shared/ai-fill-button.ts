import { Component, computed, inject, input, output } from '@angular/core';
import { Button } from 'primeng/button';
import { Tooltip } from 'primeng/tooltip';
import { AiStatusStore } from '../core/ai-status.store';

/**
 * Small sparkle button placed in the corner of one text box. It asks the AI to
 * write only that box. Put it inside a `relative` wrapper next to the field.
 */
@Component({
  selector: 'app-ai-fill-button',
  imports: [Button, Tooltip],
  host: { class: 'absolute right-1 top-1' },
  template: `
    <span [pTooltip]="tooltip()" tooltipPosition="left">
      <p-button
        icon="pi pi-sparkles"
        severity="help"
        [text]="true"
        [rounded]="true"
        size="small"
        [loading]="loading()"
        [disabled]="!aiStatus.enabled() || disabled()"
        [ariaLabel]="'Write ' + field() + ' with AI'"
        (onClick)="fill.emit()"
      />
    </span>
  `,
})
export class AiFillButton {
  protected readonly aiStatus = inject(AiStatusStore);

  /** Name of the box, used in the tooltip and for screen readers */
  readonly field = input.required<string>();
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly fill = output<void>();

  protected readonly tooltip = computed(() =>
    this.aiStatus.enabled()
      ? `Write "${this.field()}" with AI from the other fields`
      : 'AI assistant is not configured. You can continue manually.',
  );
}
