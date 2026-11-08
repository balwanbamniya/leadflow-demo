import Link from "next/link";
import { redirect } from "next/navigation";
import { FormField } from "@/components/form-field";
import { CtaButton } from "@/components/ui/cta-button";
import { getSession } from "@/lib/dal";
import { signUp } from "./actions";

const signupErrors: Record<string, string> = {
  invalid:
    "Check your details — a name, a valid email and an 8+ character password are required.",
  mismatch: "The two passwords don't match.",
  taken:
    "We couldn't create that account. If you already have one, sign in instead.",
  "too-many": "Too many sign-ups from this network. Try again in an hour.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; email?: string }>;
}) {
  const session = await getSession();
  if (session && !session.user.deactivatedAt) {
    redirect(
      session.user.role === "customer" ? "/customer-portal" : "/dashboard",
    );
  }
  const { error, email } = await searchParams;

  return (
    <div className="space-y-10">
      <header>
        <p className="font-nouveau text-sm italic text-info">Client account</p>
        <h1 className="mt-2 font-display type-display font-extrabold">
          Create your account
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Track your requests, appointments and invoices in one place.
        </p>
      </header>

      <form action={signUp} className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="name"
          label="Name"
          autoComplete="name"
          required
          className="sm:col-span-2"
        />
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          defaultValue={email}
          required
          className="sm:col-span-2"
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="At least 8 characters."
        />
        <FormField
          id="confirmPassword"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive sm:col-span-2">
            {signupErrors[error] ?? signupErrors.invalid}
          </p>
        )}
        <CtaButton type="submit" className="w-full sm:col-span-2">
          Create account
        </CtaButton>
      </form>

      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-link underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
