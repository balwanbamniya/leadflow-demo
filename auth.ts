import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema/auth";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Also used for staff invites, so the link outlives a weekend.
    resetPasswordTokenExpiresIn: 60 * 60 * 48,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      try {
        const [{ sendEmail }, business, reset, invite] = await Promise.all([
          import("@/lib/email"),
          import("@/lib/business"),
          import("@/emails/password-reset"),
          import("@/emails/team-invite"),
        ]);
        const brand = business.toEmailBrand(
          await business.getBusinessSettings(),
        );
        // Invited team members haven't proven their inbox yet; their first
        // "reset" is really choosing a password.
        const role = (user as { role?: string }).role;
        const isInvite = !user.emailVerified && role !== "customer";
        await sendEmail({
          to: user.email,
          subject: isInvite
            ? `You've been added to ${brand.name}`
            : `Reset your ${brand.name} password`,
          react: isInvite
            ? createElement(invite.TeamInviteEmail, {
                brand,
                name: user.name,
                url,
              })
            : createElement(reset.PasswordResetEmail, {
                brand,
                name: user.name,
                url,
              }),
        });
      } catch (error) {
        console.warn("Password email not sent", error);
      }
    },
    // The reset link reached their inbox, so the address is proven.
    onPasswordReset: async ({ user }) => {
      await db
        .update(schema.user)
        .set({ emailVerified: true })
        .where(eq(schema.user.id, user.id));
    },
  },
  emailVerification: {
    // Verification isn't required to sign in — it's what lets a new account
    // claim records staff already hold for that email (lib/customer-profile.ts).
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      try {
        // Imported lazily: lib/email is server-only, and the seed script loads
        // this file outside Next.js, where that import throws.
        const [{ sendEmail }, { VerifyEmail }, business] = await Promise.all([
          import("@/lib/email"),
          import("@/emails/verify-email"),
          import("@/lib/business"),
        ]);
        const brand = business.toEmailBrand(
          await business.getBusinessSettings(),
        );
        await sendEmail({
          to: user.email,
          subject: `Confirm your email for ${brand.name}`,
          react: createElement(VerifyEmail, { brand, name: user.name, url }),
        });
      } catch (error) {
        // A missing email must never block sign-up.
        console.warn("Verification email not sent", error);
      }
    },
  },
  user: {
    additionalFields: {
      role: {
        type: ["owner", "staff", "customer"],
        required: false,
        defaultValue: "customer",
        input: false,
      },
      deactivatedAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Deactivated team members can't start a session (sign-in fails).
        before: async (session) => {
          const account = await db.query.user.findFirst({
            where: eq(schema.user.id, session.userId),
            columns: { deactivatedAt: true },
          });
          return account?.deactivatedAt ? false : undefined;
        },
      },
    },
  },
  plugins: [nextCookies()],
});
