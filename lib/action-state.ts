export type ActionState = {
  ok?: boolean;
  error?: string;
  /** The change was saved but a side effect (usually an email) failed — shown instead of the success message. */
  warning?: string;
};

/** Used when a record was saved but its notification email didn't go out. */
export function emailWarning(
  sent: { ok: boolean },
  message: string,
): string | undefined {
  return sent.ok ? undefined : message;
}

/** For forms with per-field validation messages. */
export type FormState = ActionState & {
  errors?: Record<string, string[]>;
};
