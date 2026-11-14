import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Checkbox } from 'primeng/checkbox';
import { FishboneCategory, FishboneCauseDto } from '../../../core/api';
import { FISHBONE_CATEGORY } from '../../../shared/labels';

/** One bone of the fishbone diagram: the causes of one 6M category. */
@Component({
  selector: 'app-fishbone-category-card',
  imports: [FormsModule, Button, Card, Checkbox],
  template: `
    <p-card class="h-full">
      <ng-template #title>
        <div class="flex items-center justify-between gap-2">
          <span class="text-base">{{ labels[category()].label }}</span>
          @if (editable()) {
            <p-button
              icon="pi pi-plus"
              size="small"
              [text]="true"
              [rounded]="true"
              [ariaLabel]="'Add cause to ' + labels[category()].label"
              (onClick)="add.emit()"
            />
          }
        </div>
      </ng-template>
      <ng-template #subtitle>{{ labels[category()].hint }}</ng-template>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        @for (cause of causes(); track cause.id) {
          <li
            class="rounded-border border p-2"
            [class]="cause.isRootCause ? 'border-primary' : 'border-surface'"
          >
            <div class="flex items-start justify-between gap-2">
              <span>{{ cause.description }}</span>
              @if (editable()) {
                <p-button
                  icon="pi pi-trash"
                  size="small"
                  severity="danger"
                  [text]="true"
                  [rounded]="true"
                  ariaLabel="Remove cause"
                  (onClick)="remove.emit(cause)"
                />
              }
            </div>
            @if (cause.evidence) {
              <small class="text-muted-color"
                ><i class="pi pi-paperclip"></i> {{ cause.evidence }}</small
              >
            }
            <div class="mt-1 flex items-center gap-2">
              <p-checkbox
                [inputId]="'root-' + cause.id"
                [binary]="true"
                [ngModel]="cause.isRootCause"
                (ngModelChange)="toggleRootCause.emit({ cause, isRootCause: $event })"
                [disabled]="!editable()"
              />
              <label [for]="'root-' + cause.id" class="text-sm">Confirmed root cause</label>
            </div>
          </li>
        } @empty {
          <li class="text-sm text-muted-color">No causes</li>
        }
      </ul>
    </p-card>
  `,
})
export class FishboneCategoryCard {
  protected readonly labels = FISHBONE_CATEGORY;

  readonly category = input.required<FishboneCategory>();
  readonly causes = input.required<FishboneCauseDto[]>();
  readonly editable = input(false);
  readonly add = output<void>();
  readonly remove = output<FishboneCauseDto>();
  readonly toggleRootCause = output<{ cause: FishboneCauseDto; isRootCause: boolean }>();
}
