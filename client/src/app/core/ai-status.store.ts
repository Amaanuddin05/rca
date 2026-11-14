import { Injectable, inject, signal } from '@angular/core';
import { AiDecisionOutcome, AiService, AiStatusDto } from './api';
import { CurrentUserStore } from './current-user.store';

/** Whether the AI assistant is available, and recording of user decisions on suggestions. */
@Injectable({ providedIn: 'root' })
export class AiStatusStore {
  private readonly aiApi = inject(AiService);
  private readonly currentUser = inject(CurrentUserStore);

  readonly status = signal<AiStatusDto | null>(null);

  load(): void {
    this.aiApi.status().subscribe({
      next: (status) => this.status.set(status),
      error: () => this.status.set({ enabled: false, defaultModel: '', reasoningModel: '' }),
    });
  }

  enabled(): boolean {
    return this.status()?.enabled ?? false;
  }

  /** Logs whether the user accepted (and edited) or discarded a suggestion. */
  recordDecision(interactionId: string | null, accepted: boolean, wasEdited = false): void {
    if (!interactionId) {
      return;
    }
    this.aiApi
      .decide({
        interactionId,
        aiDecisionDto: {
          outcome: accepted ? AiDecisionOutcome.Accepted : AiDecisionOutcome.Rejected,
          wasEdited,
          actorId: this.currentUser.requireUserId(),
        },
      })
      .subscribe({ error: () => undefined });
  }
}
