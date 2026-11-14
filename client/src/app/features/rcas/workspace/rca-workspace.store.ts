import { Injectable, computed, inject, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { EMPTY, Observable, catchError, defer, finalize, tap } from 'rxjs';
import {
  CatalogService,
  FailureCodeDto,
  FailureCodeType,
  RcaDetailDto,
  RcaStatus,
  RcasService,
  UpdateRcaDto,
} from '../../../core/api';

/**
 * State of one RCA in the workspace. Every write endpoint returns the full,
 * updated RCA, so the store simply replaces its copy after each save.
 */
@Injectable()
export class RcaWorkspaceStore {
  private readonly rcasApi = inject(RcasService);
  private readonly catalogApi = inject(CatalogService);
  private readonly messages = inject(MessageService);

  readonly rca = signal<RcaDetailDto | null>(null);
  readonly failureCodes = signal<FailureCodeDto[]>([]);
  readonly saving = signal(false);

  readonly editable = computed(() => this.rca()?.status === RcaStatus.Draft);
  readonly actionsTrackable = computed(() => {
    const status = this.rca()?.status;
    return status === RcaStatus.Draft || status === RcaStatus.Approved;
  });
  readonly codesByType = computed(() => {
    const codes = this.failureCodes();
    const ofType = (type: FailureCodeType) => codes.filter((code) => code.type === type);
    return {
      modes: ofType(FailureCodeType.Mode),
      mechanisms: ofType(FailureCodeType.Mechanism),
      causes: ofType(FailureCodeType.Cause),
    };
  });

  load(id: string): void {
    this.rcasApi
      .getRca({ id })
      .pipe(catchError(() => EMPTY))
      .subscribe((rca) => {
        this.rca.set(rca);
        this.catalogApi
          .listFailureCodes({ assetClassId: rca.workOrder.asset.assetClass.id })
          .subscribe((codes) => this.failureCodes.set(codes));
      });
  }

  requireId(): string {
    const rca = this.rca();
    if (!rca) {
      throw new Error('RCA not loaded');
    }
    return rca.id;
  }

  update(patch: UpdateRcaDto, successMessage = 'Saved'): Observable<RcaDetailDto> {
    return this.save(
      this.rcasApi.updateRca({ id: this.requireId(), updateRcaDto: patch }),
      successMessage,
    );
  }

  /**
   * Wraps a write request: stores the returned RCA and confirms with a toast.
   * Errors complete silently because the interceptor already reported them.
   */
  save(request: Observable<RcaDetailDto>, successMessage = 'Saved'): Observable<RcaDetailDto> {
    return defer(() => {
      this.saving.set(true);
      return request.pipe(
        tap((rca) => {
          this.rca.set(rca);
          if (successMessage) {
            this.messages.add({ severity: 'success', summary: successMessage, life: 2500 });
          }
        }),
        // The HTTP interceptor already showed the error; keep the current state.
        catchError(() => EMPTY),
        finalize(() => this.saving.set(false)),
      );
    });
  }
}
