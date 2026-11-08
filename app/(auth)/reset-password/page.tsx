import Link from "next/link";
import { FormField } from "@/components/form-field";
import { CtaButton } from "@/components/ui/cta-button";
import { resetPassword } from "./actions";

const errors: Record<string, string> = {
  short: "Use at least 8 characters.",
  mismatch: "The two passwords don't match.",
};

/** better-auth's emailed link validates the token, then lands here with `?token=` (or `?error=INVALID_TOKEN`). */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const invalid = !token || error === "INVALID_TOKEN";

  return (
    <div className="space-y-10">
      <header>
        <p className="font-nouveau text-sm italic text-info">Account help</p>
        <h1 className="mt-2 font-display type-display font-extrabold">
          Choose a new password
        </h1>
      </header>

      {invalid ? (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-destructive">
            This link has expired or was already used.
          </p>
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-link underline-offset-4 hover:underline"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form action={resetPassword} className="space-y-5">
          <input type="hidden" name="token" value={token} />
          <FormField
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            hint="At least 8 characters."
          />
          <FormField
            id="confirmPassword"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {errors[error] ?? errors.short}
            </p>
          )}
          <CtaButton type="submit" className="w-full">
            Save password
          </CtaButton>
        </form>
      )}
    </div>
  );
}
