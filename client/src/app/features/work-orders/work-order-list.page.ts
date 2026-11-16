import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Tooltip } from 'primeng/tooltip';
import { combineLatest, debounceTime, switchMap } from 'rxjs';
import {
  RcasService,
  WorkOrderDto,
  WorkOrderPriority,
  WorkOrderStatus,
  WorkOrdersService,
} from '../../core/api';
import { CurrentUserStore } from '../../core/current-user.store';
import { PRIORITY, RCA_STATUS, WORK_ORDER_STATUS, lookup, optionsFrom } from '../../shared/labels';

@Component({
  selector: 'app-work-order-list-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    TableModule,
    Tag,
    Button,
    Select,
    InputText,
    IconField,
    InputIcon,
    Tooltip,
  ],
  templateUrl: './work-order-list.page.html',
})
export class WorkOrderListPage {
  private readonly workOrdersApi = inject(WorkOrdersService);
  private readonly rcasApi = inject(RcasService);
  private readonly currentUser = inject(CurrentUserStore);
  private readonly router = inject(Router);

  protected readonly priority = PRIORITY;
  protected readonly status = WORK_ORDER_STATUS;
  protected readonly rcaStatus = RCA_STATUS;
  protected readonly lookup = lookup;
  protected readonly openStatus = WorkOrderStatus.Open;
  protected readonly statusOptions = optionsFrom(WORK_ORDER_STATUS);
  protected readonly priorityOptions = optionsFrom(PRIORITY);

  protected readonly search = signal('');
  protected readonly statusFilter = signal<WorkOrderStatus | null>(null);
  protected readonly priorityFilter = signal<WorkOrderPriority | null>(null);
  protected readonly workOrders = signal<WorkOrderDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly startingFor = signal<string | null>(null);

  constructor() {
    combineLatest([
      toObservable(this.search).pipe(debounceTime(250)),
      toObservable(this.statusFilter),
      toObservable(this.priorityFilter),
    ])
      .pipe(
        switchMap(([search, status, priority]) => {
          this.loading.set(true);
          return this.workOrdersApi.listWorkOrders({
            status: status ?? undefined,
            priority: priority ?? undefined,
            search: search.trim() || undefined,
          });
        }),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (workOrders) => {
          this.workOrders.set(workOrders);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  /**
   * Explains the Start RCA button. The server refuses open work orders; the
   * hint only tells the user why before they click.
   */
  protected startHint(workOrder: WorkOrderDto): string | undefined {
    switch (workOrder.status) {
      case WorkOrderStatus.Open:
        return 'Work has not started yet, so there is nothing to analyse.';
      case WorkOrderStatus.InProgress:
      case WorkOrderStatus.OnHold:
        return 'Work is not finished: downtime and the fix are still missing. Start now to save evidence early.';
      default:
        return undefined;
    }
  }

  /** Opens the existing RCA or starts a new one owned by the current user. */
  protected openOrStartRca(workOrder: WorkOrderDto): void {
    if (workOrder.rca) {
      void this.router.navigate(['/rcas', workOrder.rca.id]);
      return;
    }
    this.startingFor.set(workOrder.id);
    this.rcasApi
      .createRca({
        createRcaDto: { workOrderId: workOrder.id, ownerId: this.currentUser.requireUserId() },
      })
      .subscribe({
        next: (rca) => void this.router.navigate(['/rcas', rca.id]),
        error: () => this.startingFor.set(null),
      });
  }
}
