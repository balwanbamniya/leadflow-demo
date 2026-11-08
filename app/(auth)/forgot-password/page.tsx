import Link from "next/link";
import { FormField } from "@/components/form-field";
import { CtaButton } from "@/components/ui/cta-button";
import { requestPasswordReset } from "./actions";

const errors: Record<string, string> = {
  invalid: "Enter the email address you sign in with.",
  "too-many": "Too many reset requests. Try again in an hour.",
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { error, sent } = await searchParams;

  return (
    <div className="space-y-10">
      <header>
        <p className="font-nouveau text-sm italic text-info">Account help</p>
        <h1 className="mt-2 font-display type-display font-extrabold">
          Reset your password
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          We'll email you a link to choose a new one.
        </p>
      </header>

      {sent ? (
        <output className="block text-sm text-foreground">
          If an account exists for that address, a reset link is on its way. It
          works for 48 hours.
        </output>
      ) : (
        <form action={requestPasswordReset} className="space-y-5">
          <FormField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {errors[error] ?? errors.invalid}
            </p>
          )}
          <CtaButton type="submit" className="w-full">
            Email me a reset link
          </CtaButton>
        </form>
      )}

      <p className="text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link
          href="/login"
          className="font-medium text-link underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
