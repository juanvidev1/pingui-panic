# CI & Release workflows

This document explains the two GitHub Actions workflows that automate quality assurance and publishing for pingui-panic.

---

## CI — Continuous Integration

**File:** `.github/workflows/ci.yml`

**Triggers:**

- Push to `main`
- Pull request targeting `main`

**Jobs:**

| Job | Purpose |
|-----|---------|
| `lint-build-test` | Matrix build across Node.js 22 and 24. Installs dependencies with `--frozen-lockfile`, runs `tsc` (build), then `vitest` (tests). |
| `type-check` | Standalone TypeScript check via `tsc --noEmit` on Node 24. Catches type errors without producing output files. |

**Concurrency:** Active runs are cancelled if a newer commit is pushed to the same branch, keeping the pipeline efficient.

**Why a matrix?** The `engines` field requires `>=22`. Testing against 22 (minimum supported) and 24 (current LTS) ensures compatibility across the supported range.

**Merge gate:** Results appear in the PR status checks. All jobs must pass before merging.

---

## Release — npm publish & GitHub Release

**File:** `.github/workflows/release.yml`

**Trigger:** Pushing a tag matching `v*` (e.g., `v1.0.0`, `v1.1.0`).

**Permissions:** `contents: write` (for the GitHub Release) and `id-token: write` (for npm trusted publishing & provenance).

**Jobs:**

| Job | Depends on | Purpose |
|-----|------------|---------|
| `ci` | — | Reuses the CI workflow to validate the commit before publishing. |
| `publish` | `ci` | Builds the package and publishes to npm with `--provenance` (trusted publishing + provenance attestation) and `--access public`. |
| `github-release` | `publish` | Creates a GitHub Release with auto-generated notes from commits since the last tag. |

### How to create a release

```sh
# 1. Ensure you are on main with all changes merged
git checkout main
git pull

# 2. Update the version in package.json
#    (or use `pnpm version patch | minor | major`)
pnpm version patch   # 1.0.0 → 1.0.1

# 3. Commit and push the version bump
git add package.json
git commit -m "chore: v$(node -p 'require("./package.json").version')"
git push

# 4. Tag and push the tag
VERSION=$(node -p 'require("./package.json").version')
git tag "v$VERSION"
git push origin "v$VERSION"
```

The tag push triggers the Release workflow. The CI job validates, the package is published to npm, and a GitHub Release is created automatically.

### Trusted publishing (no tokens)

This workflow uses **trusted publishing** (also called OIDC publishing) instead of a long-lived npm token. The npm registry authenticates the GitHub Action directly via OpenID Connect.

#### One-time setup

Before the first release, configure the package on npm to trust this repository:

1. Go to https://www.npmjs.com/settings/&lt;package&gt;/trusted-packages (or visit your package page → Settings → Trusted Packages)
2. Click **Add trusted package**
2. Select **GitHub Actions** as the provider
3. Enter the repository: `juanvidev1/pingui-panic`
4. Enter the workflow: `.github/workflows/release.yml`
5. Leave the environment field empty
6. Save

After this, every `pnpm publish` run from the release workflow will authenticate automatically — no secrets needed.

#### npm provenance

The `--provenance` flag publishes a [provenance statement](https://docs.npmjs.com/generating-provenance-statements) attesting that the package was built and published from this GitHub repository. Consumers can verify that the published artifact matches the source code in this repo.

---

## Visual summary

```
       Push to main ──► CI (build + test on 22 & 24)
              │
   PR to main ──► CI (build + test, blocks merge)
              │
 Push tag v* ──► CI ──► npm publish ──► GitHub Release
```
