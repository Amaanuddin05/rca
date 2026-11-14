import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MessageService } from 'primeng/api';
import { catchError, throwError } from 'rxjs';

/** Shows every failed API call as a toast with the server's message. */
export const httpErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const messages = inject(MessageService);
  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        messages.add({
          severity: error.status === 429 || error.status === 503 ? 'warn' : 'error',
          summary: summaryFor(error),
          detail: detailFor(error),
          life: 6000,
        });
      }
      return throwError(() => error);
    }),
  );
};

function summaryFor(error: HttpErrorResponse): string {
  if (error.status === 0) return 'Server not reachable';
  if (error.url?.includes('/ai')) return 'AI assistant';
  if (error.status === 409) return 'Not possible in this status';
  return 'Request failed';
}

function detailFor(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  if (body && typeof body === 'object') {
    const { message, issues } = body as { message?: unknown; issues?: unknown };
    if (Array.isArray(issues)) return issues.join(' ');
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  return error.message;
}
