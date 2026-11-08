import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // `server-only` throws outside React Server Components; unit tests run in plain Node.
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    env: {
      NEXT_PUBLIC_BUSINESS_TIMEZONE: "Asia/Kolkata",
      // Lets modules that import the db client or env load; unit tests never query it.
      DATABASE_URL: "postgres://test:test@localhost:5432/test",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
    },
    coverage: {
      provider: "v8",
      include: [
        "lib/**",
        "actions/public.ts",
        "app/api/razorpay/**",
        "app/api/site/**",
        "app/api/webhooks/**",
        "app/api/ai/**",
      ],
      exclude: ["lib/queries/**", "lib/ornament/**"],
      thresholds: {
        lines: 60,
        branches: 55,
      },
    },
  },
});
