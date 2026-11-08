import Link from "next/link";
import { redirect } from "next/navigation";
import { FormField } from "@/components/form-field";
import { CtaButton } from "@/components/ui/cta-button";
import { getBusinessSettings } from "@/lib/business";
import { getSession } from "@/lib/dal";
import { postLoginPath } from "@/lib/redirects";
import { signIn } from "./actions";

const loginErrors: Record<string, string> = {
  invalid: "Invalid email or password.",
  "too-many": "Too many sign-in attempts. Wait ten minutes and try again.",
  deactivated:
    "This account has been deactivated. Ask the business owner to restore access.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; reset?: string }>;
}) {
  const [{ error, next, reset }, session, business] = await Promise.all([
    searchParams,
    getSession(),
    getBusinessSettings(),
  ]);
  if (session && !session.user.deactivatedAt) {
    redirect(postLoginPath(next, session.user.role));
  }

  return (
    <div className="space-y-10">
      <header>
        <p className="font-nouveau text-sm italic text-info">Welcome back</p>
        <h1 className="mt-2 font-display type-display font-extrabold">
          Sign in to {business.name}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Use your email and password to access your client portal or workspace.
        </p>
      </header>

      <form action={signIn} className="space-y-5">
        {next && <input type="hidden" name="next" value={next} />}
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          hint={
            <Link
              href="/forgot-password"
              className="text-link underline-offset-4 hover:underline"
            >
              Forgot your password?
            </Link>
          }
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {loginErrors[error] ?? loginErrors.invalid}
          </p>
        )}
        {reset && !error && (
          <output className="block text-sm text-success">
            Password updated — sign in with your new password.
          </output>
        )}
        <CtaButton type="submit" className="w-full">
          Sign in
        </CtaButton>
      </form>

      <p className="text-sm text-muted-foreground">
        New client?{" "}
        <Link
          href="/signup"
          className="font-medium text-link underline-offset-4 hover:underline"
        >
          Create a client account
        </Link>
      </p>
    </div>
  );
}
