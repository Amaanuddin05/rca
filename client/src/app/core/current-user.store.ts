import { Injectable, computed, inject, signal } from '@angular/core';
import { UserDto, UserRole, UsersService } from './api';

const STORAGE_KEY = 'rca.currentUserId';

/**
 * Simple user picker instead of authentication (out of scope for this app).
 * The chosen user is remembered in this browser only.
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserStore {
  private readonly usersApi = inject(UsersService);

  readonly users = signal<UserDto[]>([]);
  private readonly selectedId = signal<string | null>(readStoredId());

  readonly user = computed(() => {
    const users = this.users();
    return users.find((user) => user.id === this.selectedId()) ?? users.at(0) ?? null;
  });
  readonly canReview = computed(() => {
    const role = this.user()?.role;
    return role === UserRole.Reviewer || role === UserRole.Manager;
  });

  load(): void {
    this.usersApi.listUsers().subscribe({
      next: (users) => this.users.set(users),
      error: () => this.users.set([]),
    });
  }

  select(userId: string): void {
    this.selectedId.set(userId);
    try {
      localStorage.setItem(STORAGE_KEY, userId);
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this tab only.
    }
  }

  /** Id of the acting user, for API calls that record who did something. */
  requireUserId(): string {
    const user = this.user();
    if (!user) {
      throw new Error('No user selected');
    }
    return user.id;
  }
}

function readStoredId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
