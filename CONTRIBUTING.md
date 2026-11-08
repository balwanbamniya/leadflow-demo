# Contributing to LeadFlow

Thank you for contributing to LeadFlow! To maintain code quality, security, and developer velocity, please review these guidelines before submitting changes.

---

## 1. Commit Conventions

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification. Commits should use the following prefixes:

- `feat(scope):` A new feature (e.g. `feat(inbox): support voice notes`)
- `fix(scope):` A bug fix (e.g. `fix(payments): serialize concurrent order settlement`)
- `refactor(scope):` Code change that neither fixes a bug nor adds a feature
- `perf(scope):` Performance improvement (e.g. `perf(cron): prune unbounded tables`)
- `test(scope):` Adding missing tests or correcting existing tests
- `chore(scope):` Build process, dependency updates, or tool configurations
- `docs(scope):` Documentation updates

Common scopes include: `payments`, `inbox`, `booking`, `crm`, `webhooks`, `cron`, `ai`, `auth`, `config`, `ci`.

---

## 2. Local Development Setup

Ensure you have a supported Node.js and pnpm version installed:
- **Node.js**: `>=22.12.0` (CI uses `.nvmrc`)
- **pnpm**: `>=9.0.0` (see `package.json` `engines`)

```bash
# Unzip the project (or clone your own repository) and install dependencies
git clone <your-repo-url> leadflow
cd leadflow
pnpm install

# Setup local environment
cp .env.example .env.local
# Edit .env.local with your database and auth credentials

# Apply migrations and (on a throwaway/demo database only) seed the Northstar demo data
pnpm db:migrate
DEMO_SEED=1 pnpm db:seed

# Start Turbopack dev server
pnpm dev
```

---

## 3. Required Pre-flight Checks (CI)

Every pull request runs automated checks in GitHub Actions (`.github/workflows/ci.yml`). Before opening a PR or pushing your branch, ensure all four local checks pass cleanly:

```bash
# 1. Biome Linter & Formatter (must exit with 0 errors and 0 warnings)
pnpm lint

# 2. Next.js route typegen & TypeScript compilation
pnpm typecheck

# 3. Unit test suite and coverage thresholds (lines >= 60%, branches >= 55%)
pnpm test:coverage

# 4. Production build verification
pnpm build
```

---

## 4. Writing Unit Tests

All unit tests live in `tests/unit/*.test.ts`.

### Testing Principles
1. **Mocking External Services**: Never make real network requests or query live external databases in unit tests.
2. **`server-only` Stub**: Server-only modules (`import "server-only"`) are automatically stubbed in `vitest.config.mts` via `tests/stubs/server-only.ts`.
3. **Database Mocking with `fake-db.ts`**:
   For testing route handlers, DAL, or settlement logic without a running Postgres instance, use `tests/helpers/fake-db.ts`:
   ```ts
   import { createFakeDb } from "../helpers/fake-db";

   vi.mock("@/db", () => {
     const fake = createFakeDb();
     return { db: fake.db };
   });
   ```

---

## 5. Adding Database Migrations

When altering tables or adding columns:
1. Update schema files in `db/schema/*`.
2. Generate migration SQL files:
   ```bash
   pnpm db:generate
   ```
3. Verify the generated file in `drizzle/` and verify that `drizzle/meta/_journal.json` is updated.
4. Apply the migration locally:
   ```bash
   pnpm db:migrate
   ```
5. Commit both the migration SQL and journal entry together with your code changes.

> [!CAUTION]
> Never modify existing, committed migration SQL files. If a migration needs to be corrected, generate a subsequent migration.

---

## 6. Pull Request Checklist

- [ ] Commit messages follow Conventional Commits.
- [ ] Any new dashboard server component invokes `requireStaff()` or `requireOwner()`.
- [ ] Any new route handler uses `authorizeApi()`.
- [ ] Any mutation invalidates corresponding cache tags via `updateTag()`.
- [ ] New features include corresponding unit tests in `tests/unit/`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage`, and `pnpm build` pass with zero errors.
