import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from 'primeng/card';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { AssetDetailDto, AssetsService } from '../../core/api';
import { PRIORITY, RCA_STATUS, WORK_ORDER_STATUS, lookup } from '../../shared/labels';

/** Asset history: work orders, downtime and the RCAs found on this asset. */
@Component({
  selector: 'app-asset-detail-page',
  imports: [DatePipe, RouterLink, Card, Skeleton, TableModule, Tag],
  template: `
    @if (asset(); as asset) {
      <div class="flex flex-col gap-4">
        <div>
          <div class="text-sm text-muted-color">{{ asset.assetClass.name }}</div>
          <h1 class="m-0 text-2xl font-semibold">{{ asset.tag }} – {{ asset.name }}</h1>
          <p class="m-0 mt-1 text-muted-color">
            {{ asset.manufacturer }} {{ asset.model }} · {{ asset.location.site }},
            {{ asset.location.building }},
            {{ asset.location.area }}
            @if (asset.installedAt) {
              · installed {{ asset.installedAt | date: 'MMM y' }}
            }
          </p>
        </div>
        <div class="grid gap-4 md:grid-cols-3">
          <p-card>
            <div class="text-sm text-muted-color">Work orders</div>
            <div class="text-3xl font-semibold">{{ asset.workOrders.length }}</div>
          </p-card>
          <p-card>
            <div class="text-sm text-muted-color">Downtime</div>
            <div class="text-3xl font-semibold">{{ downtimeHours() }} h</div>
          </p-card>
          <p-card>
            <div class="text-sm text-muted-color">Root cause analyses</div>
            <div class="text-3xl font-semibold">{{ rcaCount() }}</div>
          </p-card>
        </div>
        <p-table [value]="asset.workOrders">
          <ng-template #header>
            <tr>
              <th>Work order</th>
              <th>Title</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Reported</th>
              <th>Root cause</th>
            </tr>
          </ng-template>
          <ng-template #body let-wo>
            <tr>
              <td class="font-medium">{{ wo.number }}</td>
              <td>{{ wo.title }}</td>
              <td>
                <p-tag
                  [value]="lookup(priority, wo.priority).label"
                  [severity]="lookup(priority, wo.priority).severity"
                />
              </td>
              <td>
                <p-tag
                  [value]="lookup(woStatus, wo.status).label"
                  [severity]="lookup(woStatus, wo.status).severity"
                />
              </td>
              <td class="whitespace-nowrap">{{ wo.reportedAt | date: 'd MMM y' }}</td>
              <td>
                @if (wo.rca) {
                  <a [routerLink]="['/rcas', wo.rca.id]" class="text-primary no-underline">{{
                    wo.rca.number
                  }}</a>
                  <p-tag
                    [value]="lookup(rcaStatus, wo.rca.status).label"
                    [severity]="lookup(rcaStatus, wo.rca.status).severity"
                    class="ml-2"
                  />
                  @if (wo.rca.rootCause) {
                    <div class="text-sm text-muted-color">{{ wo.rca.rootCause }}</div>
                  }
                } @else {
                  –
                }
              </td>
            </tr>
          </ng-template>
        </p-table>
      </div>
    } @else {
      <p-skeleton height="20rem" />
    }
  `,
})
export class AssetDetailPage implements OnInit {
  private readonly assetsApi = inject(AssetsService);

  /** Route parameter */
  readonly id = input.required<string>();

  protected readonly lookup = lookup;
  protected readonly priority = PRIORITY;
  protected readonly woStatus = WORK_ORDER_STATUS;
  protected readonly rcaStatus = RCA_STATUS;
  protected readonly asset = signal<AssetDetailDto | null>(null);

  protected readonly downtimeHours = computed(() => {
    const minutes = (this.asset()?.workOrders ?? []).reduce(
      (sum, workOrder) => sum + (workOrder.downtimeMinutes ?? 0),
      0,
    );
    return Math.round((minutes / 60) * 10) / 10;
  });
  protected readonly rcaCount = computed(
    () => (this.asset()?.workOrders ?? []).filter((workOrder) => workOrder.rca).length,
  );

  ngOnInit(): void {
    this.assetsApi.getAsset({ id: this.id() }).subscribe({
      next: (asset) => this.asset.set(asset),
      error: () => undefined,
    });
  }
}
