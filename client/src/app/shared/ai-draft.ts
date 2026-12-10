import { AiSourceDto } from '../core/api';
/**
 * An AI suggestion while the user reviews it: the original answer is kept so
 * we can record whether the user changed it before accepting.
 */
export interface AiDraft<T> {
  interactionId: string | null;
  original: T;
  /** Editable copy bound to the form */
  edit: T;
  /** Earlier records the suggestion relies on */
  sources: AiSourceDto[];
}

export function createAiDraft<T>(
  interactionId: string | null,
  suggestion: T,
  sources: AiSourceDto[] = [],
): AiDraft<T> {
  return { interactionId, original: suggestion, edit: structuredClone(suggestion), sources };
}

export function isEdited<T>(draft: AiDraft<T>): boolean {
  return JSON.stringify(draft.original) !== JSON.stringify(draft.edit);
}

/** Converts an ISO string from the API to a Date for date pickers. */
export function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(value) : null;
}
