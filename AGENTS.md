# pingui-panic — AGENTS.md

## Commands

| Action | Command |
|--------|---------|
| Install | `pnpm install` |
| Build | `pnpm build` (tsc) |
| Dev (watch) | `pnpm dev` |
| Start | `node dist/core/index.js` |
| Test (all) | `pnpm test` (vitest) |
| Single test | `pnpm test -- tests/panic.test.ts` |

Package manager is **pnpm** (`packageManager` in `package.json`). Never use npm.

## TypeScript & ESM quirks

- `"type": "module"` + `module: "NodeNext"` + `moduleResolution: "NodeNext"`
- **All local imports must include `.js` extension**, even for `.ts` files (e.g. `'../core/panic.js'`)
- `rootDir: "."` → build outputs mirror source layout under `dist/` (e.g. `src/core/index.ts` → `dist/src/core/index.js`)
- tsconfig `include` lists `src/core/**/*.ts`, `src/utils/**/*.ts`, `examples/*.ts`. Files in `src/stores/` are compiled because `src/core/` imports them.
- `types: ["node"]` in tsconfig — express types come from `@types/express` (devDep)
- TypeScript v6

## Architecture

- Public entry: `src/core/index.ts` (re-exports types, Panic interface, PanicEngine, createPanic, PanicStore)
- `createPanic(options?)` → `PanicEngine` — factory for the main API
- `PanicEngine` implements `Panic` interface: `activate`, `resolve`, `active`, `status`, `onActivate`, `onResolve`
- Store interface (`PanicStore`) with `MemoryStore` default; swap via `createPanic({ store })`
- `src/utils/logger.ts` — file-based logger (note: constructor `logName` is unused, `writeLog` receives its own path)
- `src/utils/now.ts` — empty file

## Tests

- `vitest` v4 (listed as a dependency, not devDep)
- Test files in `tests/` named `*.test.ts`
- Uses `MemoryStore` directly; no external services needed
- Good test patterns: `describe`/`it`, `vi.fn()` for hooks, `expect.any(String)` for timestamps

## Project conventions

- `examples/` dir with usage samples: basic, express, bullmq, cron
- `pnpm-lock.yaml` — keep in sync
- `.nvmrc`: `v24.15.0`, `.node-version`: `24`, engine requirement `>=22`
- No CI/CD config found yet
