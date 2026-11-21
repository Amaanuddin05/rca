import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { RcaListItemDto, RcaStatus, RcasService } from '../../core/api';
import { CurrentUserStore } from '../../core/current-user.store';
import { RCA_METHOD, lookup } from '../../shared/labels';

/** RCAs waiting for an independent review. */
@Component({
  selector: 'app-review-queue-page',
  imports: [DatePipe, RouterLink, Button, Message, TableModule],
  template: `
    <div class="mb-4">
      <h1 class="m-0 text-2xl font-semibold">Review queue</h1>
      <p class="m-0 mt-1 text-muted-color">
        RCAs submitted for review. A reviewer checks the analysis, runs the AI quality check and
        approves or sends it back.
      </p>
    </div>
    @if (!currentUser.canReview()) {
      <p-message severity="info" class="mb-4" icon="pi pi-user">
        Pick a reviewer or manager in the user menu to approve RCAs.
      </p-message>
    }
    <p-table [value]="rcas()" [loading]="loading()" dataKey="id">
      <ng-template #header>
        <tr>
          <th>Number</th>
          <th>Title</th>
          <th>Asset</th>
          <th>Method</th>
          <th>Owner</th>
          <th>Updated</th>
          <th></th>
        </tr>
      </ng-template>
      <ng-template #body let-rca>
        <tr>
          <td class="font-medium">{{ rca.number }}</td>
          <td>{{ rca.title }}</td>
          <td>{{ rca.assetTag }}</td>
          <td>{{ lookup(methods, rca.method) }}</td>
          <td>{{ rca.owner.name }}</td>
          <td class="whitespace-nowrap">{{ rca.updatedAt | date: 'd MMM y' }}</td>
          <td class="text-right">
            <div class="flex justify-end gap-2">
              <p-button
                label="Report"
                icon="pi pi-file"
                size="small"
                severity="secondary"
                [text]="true"
                [routerLink]="['/rcas', rca.id, 'report']"
              />
              <p-button
                label="Review"
                icon="pi pi-arrow-right"
                iconPos="right"
                size="small"
                [routerLink]="['/review', rca.id]"
              />
            </div>
          </td>
        </tr>
      </ng-template>
      <ng-template #emptymessage>
        <tr>
          <td colspan="7" class="text-center text-muted-color">Nothing to review.</td>
        </tr>
      </ng-template>
    </p-table>
  `,
})
export class ReviewQueuePage implements OnInit {
  private readonly rcasApi = inject(RcasService);
  protected readonly currentUser = inject(CurrentUserStore);

  protected readonly lookup = lookup;
  protected readonly methods = RCA_METHOD;
  protected readonly rcas = signal<RcaListItemDto[]>([]);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    this.rcasApi.listRcas({ status: RcaStatus.InReview }).subscribe({
      next: (rcas) => {
        this.rcas.set(rcas);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
