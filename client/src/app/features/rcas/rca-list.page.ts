import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Badge } from 'primeng/badge';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { combineLatest, debounceTime, switchMap } from 'rxjs';
import { RcaListItemDto, RcaMethod, RcaStatus, RcasService } from '../../core/api';
import { CurrentUserStore } from '../../core/current-user.store';
import {
  FISHBONE_CATEGORY,
  RCA_METHOD,
  RCA_STATUS,
  lookup,
  optionsFrom,
} from '../../shared/labels';

@Component({
  selector: 'app-rca-list-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    TableModule,
    Tag,
    Badge,
    Select,
    InputText,
    IconField,
    InputIcon,
  ],
  templateUrl: './rca-list.page.html',
})
export class RcaListPage {
  private readonly rcasApi = inject(RcasService);
  protected readonly currentUser = inject(CurrentUserStore);

  protected readonly statusLabels = RCA_STATUS;
  protected readonly methodLabels = RCA_METHOD;
  protected readonly categoryLabels = FISHBONE_CATEGORY;
  protected readonly lookup = lookup;
  protected readonly statusOptions = optionsFrom(RCA_STATUS);
  protected readonly methodOptions = optionsFrom(RCA_METHOD);

  protected readonly search = signal('');
  protected readonly statusFilter = signal<RcaStatus | null>(null);
  protected readonly methodFilter = signal<RcaMethod | null>(null);
  protected readonly onlyMine = signal(false);
  protected readonly ownerOptions = [
    { label: 'All owners', value: false },
    { label: 'Owned by me', value: true },
  ];
  protected readonly rcas = signal<RcaListItemDto[]>([]);
  protected readonly loading = signal(true);

  constructor() {
    combineLatest([
      toObservable(this.search).pipe(debounceTime(250)),
      toObservable(this.statusFilter),
      toObservable(this.methodFilter),
      toObservable(this.onlyMine),
      toObservable(this.currentUser.user),
    ])
      .pipe(
        switchMap(([search, status, method, onlyMine, user]) => {
          this.loading.set(true);
          return this.rcasApi.listRcas({
            status: status ?? undefined,
            method: method ?? undefined,
            ownerId: onlyMine && user ? user.id : undefined,
            search: search.trim() || undefined,
          });
        }),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (rcas) => {
          this.rcas.set(rcas);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
