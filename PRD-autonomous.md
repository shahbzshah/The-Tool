# PRD — Autonomous Pipeline for Ideas App / Telemetry OS

**Status:** Draft for review
**Owner:** <your name>
**Target stack:** Next.js 14 App Router + TypeScript + Tailwind v4 + Prisma/Postgres + NVIDIA AI, deployed on Vercel
**Related docs:** README.md, the-tool-how-it-works.md
**References:**
- agency-agents: https://github.com/msitarzewski/agency-agents
- agency-orchestrator (YAML multi-agent runner)
- headless (uniform CLI for Claude Code / Cursor / Codex / Gemini)
- stitch-kit / Google Stitch MCP server

---

## 1. Summary

Ideas App today is a **manual** pipeline: a human scans the Play Store, picks an opportunity, chats an idea into shape, generates a Stitch prompt, uploads Stitch exports by hand, generates 19 documents, and exports a pack or pushes to GitHub. Every stage requires a human click.

This PRD adds an **optional autonomous mode** that drives the same five stages with an orchestrator, using specialized agent personas and headless coding tools. The output is the same build pack your manual pipeline already produces — plus, in later phases, a fully built and verified repo.

**Autonomous mode does not replace manual mode.** Both live side by side. Manual remains the default; autonomous is admin-gated until quotas and sandboxing are proven.

---

## 2. Problem

The manual pipeline works but is:
- **Slow** — every stage requires the user to be present
- **Repetitive** — the same steps for every keyword
- **Inconsistent** — outputs vary with how much effort the user puts in
- **Bottlenecked** — only the user can drive it

Users have asked: *can this run itself overnight and hand me a finished pack in the morning?*

---

## 3. Goals

1. **G1.** Enable a single API call or UI button to run the full Hunter → Refine → Design → Docs → Export pipeline end-to-end without human interaction (except at configured checkpoints).
2. **G2.** Preserve every existing manual pipeline feature, API route, database model, and business rule.
3. **G3.** Add a **Run** concept: each autonomous invocation is a first-class, observable, resumable, cancellable entity with a full audit trail.
4. **G4.** Enforce hard cost and quota caps per run so an autonomous run cannot bankrupt the account or exhaust the NVIDIA quota in a single call.
5. **G5.** Sandbox the headless coding step so it cannot damage the host filesystem, leak secrets, or push to `main`.
6. **G6.** Be phased so the risky integrations (Stitch MCP, headless coding) ship behind feature flags and admin-only gates until verified.

## 4. Non-goals

- **NG1.** Replacing the manual pipeline. Manual remains fully supported.
- **NG2.** Multi-tenant autonomous runs. Phase 1–3 is admin-only.
- **NG3.** Unbounded autonomy. Every run has a hard cost cap, a max retry count, and a kill switch.
- **NG4.** A general-purpose agent framework. This is a narrow pipeline orchestrator.
- **NG5.** Fine-tuning or custom model training. NVIDIA API only.
- **NG6.** Automatic merging to `main`. Headless commits go to a `run-<id>` branch only.
- **NG7.** Bypassing the existing admin gate, owner-scoping, or the strict pipeline order.

---

## 5. Personas

| Persona | Role in autonomous mode |
|---|---|
| `product/product-hunter` | Runs the Play Store scan and returns a ranked shortlist |
| `product/product-manager` | Picks the single best opportunity and justifies it in ≤ 3 lines |
| `product/product-strategist` | Drives Refine chat to a Living Idea Spec |
| `design/ux-designer` | Generates the Stitch prompt and calls the Stitch MCP |
| `engineering/technical-writer` | Generates the 19 documents |
| `engineering/full-stack-engineer` | Drives the headless coder against the exported pack |
| `engineering/qa-engineer` | Runs the verification loop and files issues |

Source the persona prompt text from `agency-agents` (`agents/<role>/<name>.md`). Do **not** invent new persona text — vendor the personas and reference them by file path.

---

## 6. Current state (do not break)

The autonomous pipeline reuses, but does not modify:

- `src/lib/ai.ts` — NVIDIA client, 120s default / 240s doc timeout, error format
- `src/lib/ai-quota.ts` — 200 calls/day, shared across accounts
- `src/lib/settings.ts` — encrypted settings store, DB wins over env
- `src/lib/auth.ts` — sessions, owner-scoping, admin gate, dev bypass
- `src/lib/docgen.ts` — 19-doc prompt builder and generator
- `src/lib/decisions.ts` — locked decisions + detection
- `src/lib/consistency.ts` — doc consistency audit
- `src/lib/export-pack.ts` — pack builder (zip and GitHub push share this)
- `src/lib/github.ts` — GitHub OAuth + Git Data API push
- `src/lib/palettes.ts` — 16 named palettes, deterministic
- `src/lib/platforms.ts` — mobile vs. web platform switch
- `src/lib/hunter/*` — Play Store scraper, scoring, revenue estimate, trends
- `src/lib/intake/*` — upload-to-idea front door
- `middleware.ts` — **must stay at the repo root** (moving it breaks the Vercel build)

Every feature listed above remains callable exactly as it is today. The autonomous layer is additive.

---

## 7. Proposed architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Ideas App UI (/autonomous)               │
│   Run list · Run detail · Start run · Pause/Resume/Cancel   │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS
┌──────────────────────────▼──────────────────────────────────┐
│              /api/autonomous/*  (Next.js routes)            │
│   Start · Status · Pause · Resume · Cancel · SSE stream     │
└──────────────────────────┬──────────────────────────────────┘
                           │ internal
┌──────────────────────────▼──────────────────────────────────┐
│         Orchestrator (src/lib/autonomous/orchestrator.ts)   │
│   Wraps agency-orchestrator. Loads YAML workflows.          │
│   Persists every stage to Prisma. Emits SSE events.         │
└──────┬───────────────┬──────────────┬───────────────────────┘
       │               │              │
┌──────▼─────┐ ┌───────▼──────┐ ┌─────▼────────────┐
│ Hunter API │ │ Refine AI    │ │ Stitch MCP       │
│ (existing) │ │ (existing)   │ │ (Phase 2)        │
└────────────┘ └──────────────┘ └──────────────────┘
                       │
              ┌────────▼─────────┐
              │ Docs API         │
              │ (existing)       │
              └────────┬─────────┘
                       │
              ┌────────▼─────────┐
              │ Export pack      │
              │ (existing)       │
              └────────┬─────────┘
                       │
              ┌────────▼─────────┐
              │ Headless coder   │
              │ (Phase 3)        │
              │ git worktree     │
              └────────┬─────────┘
                       │
              ┌────────▼─────────┐
              │ QA verify loop   │
              │ (Phase 4)        │
              └──────────────────┘
```

**Key design decisions:**

- The orchestrator is a **thin wrapper** around `agency-orchestrator`. It does not reimplement DAG scheduling, retries, or branching. It only:
  - loads YAML workflows from `workflows/`
  - resolves agent personas from `agency-agents/`
  - calls the existing `src/lib/*` APIs as tool steps
  - persists run state to Prisma
  - enforces quota and cost caps before each tool call
  - emits SSE events
- Every stage transition writes a `RunStage` row. A crashed run is resumable from the last completed stage.
- The headless coder runs in a **`git worktree`** created from the target repo — never the working tree.
- Stitch MCP is feature-flagged. If unavailable, the run pauses and asks the human to upload the Stitch export manually via the existing Design page.

---

## 8. Data model (Prisma additions)

Add to `prisma/schema.prisma`:

```prisma
model AutonomousRun {
  id            String   @id @default(cuid())
  userId        String
  seedKeyword   String?
  seedIntakeId  String?   // if started from /intake/[id]
  workflowId    String    // which YAML file, e.g. "full-pipeline"
  status        RunStatus @default(QUEUED)
  currentStage  String?
  projectId     String?   // populated once a project is created
  opportunityId String?   // populated after Hunter picks one
  ideaId        String?   // populated after Refine
  stitchExport  String?   // populated after Design uploads
  packPath      String?   // populated after Export
  repoUrl       String?   // populated after headless coding
  branch        String?   // run-<id> branch on the target repo
  maxCalls      Int      @default(50)
  maxCostUsd    Float    @default(5.0)
  callsUsed     Int      @default(0)
  costUsedUsd   Float    @default(0)
  retryCount    Int      @default(0)
  maxRetries    Int      @default(3)
  pausedAt      DateTime?
  startedAt     DateTime @default(now())
  finishedAt    DateTime?
  error         String?
  notes         Json?
  stages        RunStage[]
  user          User     @relation(fields: [userId], references: [id])
  @@index([userId, status])
  @@index([status, startedAt])
}

enum RunStatus {
  QUEUED
  RUNNING
  PAUSED
  AWAITING_APPROVAL
  DONE
  FAILED
  CANCELLED
}

model RunStage {
  id            String   @id @default(cuid())
  runId         String
  stage         String   // "hunt" | "pick" | "refine" | "design" | "docs" | "export" | "code" | "verify"
  attempt       Int      @default(1)
  status        StageStatus @default(RUNNING)
  input         Json?
  output        Json?
  tokensUsed    Int      @default(0)
  costUsd       Float    @default(0)
  durationMs    Int?
  error         String?
  startedAt     DateTime @default(now())
  finishedAt    DateTime?
  run           AutonomousRun @relation(fields: [runId], references: [id], onDelete: Cascade)
  @@unique([runId, stage, attempt])
  @@index([runId, startedAt])
}

enum StageStatus {
  RUNNING
  SUCCEEDED
  FAILED
  SKIPPED
  AWAITING_HUMAN
}
```

The `User` model gains a relation:

```prisma
model User {
  // ...existing fields
  autonomousRuns AutonomousRun[]
}
```

Run `npx prisma db push` after adding. Do **not** write a migration that changes existing columns.

---

## 9. New API surface

All routes require an authenticated session and are **admin-only in Phase 1–2**. Phase 3+ extends to any signed-in user with `AUTONOMOUS_USER_ENABLED=true` in Settings.

### `POST /api/autonomous/runs`

Start a run.

```jsonc
// request
{
  "workflowId": "full-pipeline",      // required
  "seedKeyword": "minimalist habit tracker", // optional if seedIntakeId present
  "seedIntakeId": "intk_...",         // optional if seedKeyword present
  "options": {
    "maxCalls": 50,
    "maxCostUsd": 5.0,
    "maxRetries": 3,
    "requireApprovalBeforePush": true, // Phase 3+
    "requireApprovalBeforeCode": true, // Phase 3+
    "platform": "web" | "mobile"
  }
}
// response 201
{ "runId": "run_...", "status": "QUEUED" }
```

### `GET /api/autonomous/runs`

List runs for the signed-in user, paginated.

### `GET /api/autonomous/runs/[id]`

Return the run plus its stages, ordered by `startedAt`.

### `GET /api/autonomous/runs/[id]/stream`

Server-Sent Events. Emits on each stage transition:

```
event: stage
data: { "stage": "refine", "status": "RUNNING", "attempt": 1 }

event: progress
data: { "callsUsed": 12, "costUsedUsd": 0.34 }

event: done
data: { "status": "DONE", "repoUrl": "https://github.com/..." }
```

### `POST /api/autonomous/runs/[id]/pause`

Pause the run. The orchestrator finishes the current stage and stops.

### `POST /api/autonomous/runs/[id]/resume`

Resume a paused run from the last completed stage.

### `POST /api/autonomous/runs/[id]/cancel`

Cancel the run. In-flight stage finishes, subsequent stages are skipped, status → `CANCELLED`.

### `POST /api/autonomous/runs/[id]/approve`

Approve an `AWAITING_APPROVAL` checkpoint. Body: `{ "stage": "code" }` or `{ "stage": "push" }`.

### `DELETE /api/autonomous/runs/[id]`

Delete a finished or cancelled run (admin only).

**All routes** call `requireUser(req)` from `src/lib/auth.ts`. Admin check uses the existing `isAdmin()` helper.

---

## 10. New UI

### `/autonomous` — Run list

- Card list of runs, newest first: status pill, seed keyword, stage progress bar (1–5 + code + verify), cost used, time elapsed, link to detail
- "New run" button (primary, rust-red)
- Empty state: "No autonomous runs yet. Start one to let the pipeline run itself."
- Filter: status, date range
- Only visible to admin in Phase 1–2

### `/autonomous/new` — Start a run

- Seed: keyword field **or** a link to `/intake/[id]`
- Workflow picker (only `full-pipeline` in Phase 1)
- Options (collapsed by default): max calls, max cost USD, max retries, require-approval-before-code, require-approval-before-push, platform
- "Start run" primary button
- Explainer card: what the run will do, roughly how long it takes, and the cost cap

### `/autonomous/[id]` — Run detail (live)

- Header: run ID, status, seed, elapsed, cost used, calls used (mono)
- Stage timeline (vertical): Hunt → Pick → Refine → Design → Docs → Export → Code → Verify. Each stage shows:
  - Status icon (running spinner, tick, cross, pause, awaiting-human)
  - Duration and tokens used
  - Collapsible JSON input/output
  - On failure: the error and a "Retry stage" button (respects `maxRetries`)
- Live log panel (SSE) that streams orchestrator events
- Action bar (sticky): Pause / Resume / Cancel / Approve / Delete
- When `AWAITING_APPROVAL`: prominent banner + Approve button at the top, with the pending stage shown
- When `DONE`: a "View build pack" link to `/export/[ideaId]` and, if coded, a "View repo" link

All screens use the existing design system (cream paper, rust-red, serif display, mono numbers, small-caps labels, light + dark). No new visual language.

**Navigation:** add an "Autonomous" link to the header, visible only to admins in Phase 1–2. In Phase 3+ it shows to any user with the feature flag on.

---

## 11. Workflows (YAML)

Store workflow definitions in `workflows/`. Each file is loaded by the orchestrator on run start.

### `workflows/full-pipeline.yaml`

```yaml
id: full-pipeline
name: "Full autonomous pipeline"
version: 1
agents_dir: "agency-agents"
llm:
  provider: "nvidia"   # routed through src/lib/ai.ts
  model_setting_key: "NVIDIA_MODEL"

stages:
  - id: hunt
    persona: "product/product-hunter"
    tools: ["hunter.scan", "hunter.rank"]
    input: { keyword: "{{seedKeyword}}" }
    output: { opportunities: "array" }
    max_calls: 3

  - id: pick
    persona: "product/product-manager"
    tools: []
    input: { opportunities: "{{hunt.opportunities}}" }
    output: { chosen_opportunity_id: "string", rationale: "string" }
    max_calls: 2
    depends_on: [hunt]

  - id: refine
    persona: "product/product-strategist"
    tools: ["refine.chat", "refine.approve"]
    input: { opportunity_id: "{{pick.chosen_opportunity_id}}" }
    output: { project_id: "string", idea_id: "string", spec: "object" }
    max_calls: 15
    depends_on: [pick]

  - id: design
    persona: "design/ux-designer"
    tools: ["design.generate_prompt", "stitch.generate_screens", "design.upload"]
    input: { idea_id: "{{refine.idea_id}}" }
    output: { stitch_export_id: "string" }
    max_calls: 8
    depends_on: [refine]
    fallback: "await_human_upload"   # if Stitch MCP unavailable

  - id: docs
    persona: "engineering/technical-writer"
    tools: ["docs.generate_all", "docs.consistency_check"]
    input: { idea_id: "{{refine.idea_id}}", stitch_export_id: "{{design.stitch_export_id}}" }
    output: { doc_pack_id: "string", issues: "array" }
    max_calls: 19
    depends_on: [design]

  - id: export
    persona: "engineering/technical-writer"
    tools: ["export.build_pack"]
    input: { idea_id: "{{refine.idea_id}}" }
    output: { pack_path: "string" }
    max_calls: 0
    depends_on: [docs]

  - id: code
    persona: "engineering/full-stack-engineer"
    tools: ["headless.code"]
    input: { pack_path: "{{export.pack_path}}", branch: "run-{{runId}}" }
    output: { repo_url: "string", branch: "string" }
    max_calls: 0
    depends_on: [export]
    approval: "requireApprovalBeforeCode"
    phase: 3

  - id: verify
    persona: "engineering/qa-engineer"
    tools: ["headless.test", "headless.fix"]
    input: { repo_url: "{{code.repo_url}}", branch: "{{code.branch}}" }
    output: { tests_passed: "boolean", issues: "array" }
    max_calls: 0
    depends_on: [code]
    max_retries: 3
    phase: 4
```

Stages with `phase: 3` or `phase: 4` are skipped in Phase 1 runs — the run ends at `export` with status `DONE`, the same build pack the manual pipeline produces.

---

## 12. Orchestrator implementation

Create `src/lib/autonomous/orchestrator.ts`:

```typescript
export type StartRunInput = {
  userId: string;
  workflowId: string;
  seedKeyword?: string;
  seedIntakeId?: string;
  options: {
    maxCalls: number;
    maxCostUsd: number;
    maxRetries: number;
    requireApprovalBeforeCode: boolean;
    requireApprovalBeforePush: boolean;
    platform: "web" | "mobile";
  };
};

export async function startRun(input: StartRunInput): Promise<{ runId: string }>;
export async function pauseRun(runId: string): Promise<void>;
export async function resumeRun(runId: string): Promise<void>;
export async function cancelRun(runId: string): Promise<void>;
export async function approveStage(runId: string, stage: string): Promise<void>;
```

Behavior:

1. Load YAML from `workflows/<workflowId>.yaml`.
2. Create `AutonomousRun` with status `QUEUED`.
3. Spawn `runStage` for the first stage.
4. Each stage:
   - Checks pause/cancel flags in the DB before starting.
   - Checks `callsUsed < maxCalls` and `costUsedUsd < maxCostUsd`. If exceeded, set status `PAUSED` with `error = "quota_exhausted"`.
   - Checks `retryCount < maxRetries` before retrying a failed stage.
   - Loads the persona prompt from `agency-agents/agents/<role>.md`.
   - Injects the stage's `input` (resolved against previous stage outputs).
   - Calls the tool via the existing `src/lib/*` functions.
   - Increments `callsUsed` and `costUsedUsd` from the NVIDIA client's response.
   - Writes a `RunStage` row with input/output/duration/error.
   - Emits an SSE event.
5. On all stages complete → status `DONE`, `finishedAt` set.
6. On failure with retries exhausted → status `FAILED`, `error` set.
7. On cancel → remaining stages `SKIPPED`, status `CANCELLED`.

**Tool dispatch map** — the only place where autonomous runs touch existing code:

| Tool name | Maps to |
|---|---|
| `hunter.scan` | `POST /api/hunter/scan` handler (call the underlying function directly, not HTTP) |
| `hunter.rank` | `src/lib/hunter/scoring.ts` |
| `refine.chat` | `src/lib/ai.ts` with the Refine system prompt |
| `refine.approve` | the route that marks an idea as approved |
| `design.generate_prompt` | `src/lib/palettes.ts` + the prompt builder in the Design route |
| `stitch.generate_screens` | `src/lib/autonomous/stitch-mcp.ts` (Phase 2) |
| `design.upload` | the Stitch upload route handler |
| `docs.generate_all` | `src/lib/docgen.ts` loop over 19 docs |
| `docs.consistency_check` | `src/lib/consistency.ts` |
| `export.build_pack` | `src/lib/export-pack.ts` |
| `headless.code` | `src/lib/autonomous/headless.ts` (Phase 3) |
| `headless.test`, `headless.fix` | `src/lib/autonomous/headless.ts` (Phase 4) |

**Do not** create parallel implementations of any of these. Import and call the existing functions.

---

## 13. Stitch MCP integration (Phase 2)

Create `src/lib/autonomous/stitch-mcp.ts`:

```typescript
export async function generateScreens(prompt: string, projectId: string): Promise<{ exportId: string; screens: string[] }>;
export async function isAvailable(): Promise<boolean>;
```

Behavior:
- Uses `stitch-kit` MCP server via stdio (spawned as a child process) or SSE, whichever the current `stitch-kit` version exposes. Detect by reading its `--help` at startup once; cache the result for the process lifetime.
- Calls the MCP tool that takes a prompt and returns screen artifacts.
- Downloads the resulting export folder into a temp directory, then calls the existing Design upload handler to save it against the project.
- On any MCP error, returns `{ available: false }` so the orchestrator can fall back to `await_human_upload`.

**Safety:**
- Never pass the user's NVIDIA key or GitHub token to the MCP subprocess.
- Cap the MCP subprocess lifetime at 10 minutes and kill it on timeout.
- Validate returned screen files against an allowlist of image MIME types before writing.

**Fallback:** if `isAvailable()` returns false, the run pauses at `design` with status `AWAITING_APPROVAL`, a `RunStage` row of `AWAITING_HUMAN`, and the run detail UI shows "Upload your Stitch export to continue" with a link to `/stitch/[projectId]`. Uploading there resumes the run.

---

## 14. Headless coder integration (Phase 3)

Create `src/lib/autonomous/headless.ts`:

```typescript
export type HeadlessRunInput = {
  packPath: string;
  runId: string;
  branch: string;
  maxTokens: number;
  maxIterations: number;
};

export async function codeFromPack(input: HeadlessRunInput): Promise<{
  repoUrl: string;
  branch: string;
  commitSha: string;
  iterations: number;
  tokensUsed: number;
}>;
```

Behavior:
1. Create a temp directory `os.tmpdir()/ideasapp-run-<runId>`.
2. `git init` and write the pack files there.
3. Create branch `run-<runId>` (never `main`).
4. Spawn the `headless` CLI with the configured coder:
   ```
   headless claude-code --prompt-file <packPath>/MASTER_PROMPT.md \
     --cwd <tempDir> --max-tokens <maxTokens> --max-iterations <maxIterations>
   ```
   (Fallback to `headless cursor` if `claude-code` is unavailable.)
5. Capture stdout, stderr, and the exit code.
6. If exit 0:
   - Commit the working tree to `run-<runId>`.
   - Push using the existing `src/lib/github.ts` push helper — reuse the owner-scoped OAuth flow. Never pass the token to the headless process.
   - Return the repo URL and commit SHA.
7. If exit non-zero:
   - Return the error; the orchestrator increments `retryCount` and retries if under `maxRetries`.

**Safety — mandatory:**
- **Never** run in the app's working tree. Only in the temp dir.
- **Never** give the headless process the GitHub token, the NVIDIA key, the database URL, or any env var beyond `PATH`, `HOME=<tempDir>`, `NODE_ENV=production`. Sanitize with an allowlist env.
- **Never** run in a network namespace without egress filtering if available; if not, at minimum document that the coder has network access and treat it as untrusted.
- **Kill switch:** if `AUTONOMOUS_ENABLED !== "true"`, refuse to spawn. The admin toggles this in Settings.
- **Global kill:** if `AUTONOMOUS_GLOBAL_DISABLED=true`, cancel all running runs on next tick.
- **Approval gate:** if `requireApprovalBeforeCode` or `requireApprovalBeforePush` is true, pause and set `AWAITING_APPROVAL` before spawning or pushing.

**Phase 3 acceptance requires:** one end-to-end run completes with a repo URL that clones and builds locally with `npm install && npm run build` (verified by the tester, not by the agent).

---

## 15. Verification loop (Phase 4)

Add `headless.test` and `headless.fix` tools:
- `headless.test`: runs the built app's test command (read `package.json` scripts) in the temp dir; returns pass/fail + output.
- `headless.fix`: re-invokes the coder with the failing test output as context; commits and pushes to the same `run-<id>` branch.

Cap at `maxRetries` iterations. Each iteration writes a `RunStage` row with attempt N.

---

## 16. Quota and cost controls

- **Per-run cap:** `maxCalls` (default 50) and `maxCostUsd` (default $5). Enforced before every tool call. Exceeding either pauses the run.
- **Global daily quota:** the existing 200 calls/day is shared. Autonomous runs **count against it**, and the orchestrator refuses to start a run if fewer than `maxCalls` remain today.
- **Admin-only in Phase 1–2:** only `ADMIN_EMAIL` can start a run. Phase 3+ extends via a Settings flag `AUTONOMOUS_USER_ENABLED` (admin toggles).
- **Per-user monthly cap (Phase 3+):** add `monthlyCallCap` to `User`; default 500.
- **Cost per call:** NVIDIA bills vary by model. A `costPerCallUsd` map in `src/lib/autonomous/costs.ts` (admin-editable in Settings) drives cost estimates. If unknown, default to $0.01/call and log a warning.

---

## 17. Safety and sandboxing

- **Filesystem:** headless coder runs only in `os.tmpdir()/ideasapp-run-<runId>`.
- **Git:** always a new branch `run-<runId>` on a freshly initialized repo, or a clone of the target repo if one exists. Never `main`, never `--force`.
- **Env:** allowlist only. No app secrets, no DB URL, no NVIDIA key, no GitHub token reach the headless process.
- **Network:** document as untrusted. The coder may fetch dependencies — that's necessary. If egress filtering becomes available, allowlist npm registry, PyPI, and the target's lockfile sources.
- **Timeouts:** every headless spawn has a hard wall-clock timeout (default 30 min). Kill on expiry.
- **Resource caps:** `ulimit -v` and `ulimit -f` where the OS supports it; otherwise document the risk and rely on the wall-clock timeout.
- **Kill switch:** `AUTONOMOUS_ENABLED` (per-deployment) and `AUTONOMOUS_GLOBAL_DISABLED` (emergency). Both checked before every stage.
- **Audit log:** every `RunStage` row is the audit trail. Add an admin-only `/autonomous/audit` page listing all stages across all users (admin only).

---

## 18. Phased rollout

### Phase 1 — Orchestration of existing APIs (safe, admin-only)

**Scope:** everything in §7–§12 except `stitch-mcp.ts`, `headless.ts`, and `verify`. Runs end at `export` and produce the same build pack the manual pipeline does.

**Deliverables:**
- Prisma models (`AutonomousRun`, `RunStage`)
- `src/lib/autonomous/orchestrator.ts` + tool dispatch map
- `workflows/full-pipeline.yaml`
- APIs: start, list, get, stream, pause, resume, cancel, delete
- UI: `/autonomous`, `/autonomous/new`, `/autonomous/[id]`
- Header link (admin only)
- Feature flag `AUTONOMOUS_ENABLED` in Settings

**Acceptance criteria:**
- [ ] Start a run from `/autonomous/new` with a keyword → run reaches `DONE` with a build pack zip
- [ ] Every stage writes a `RunStage` row
- [ ] SSE stream emits stage transitions and is consumed by `/autonomous/[id]`
- [ ] Pause mid-run halts after the current stage; resume continues
- [ ] Cancel marks remaining stages `SKIPPED`
- [ ] Exceeding `maxCalls` or `maxCostUsd` pauses the run with `quota_exhausted`
- [ ] Non-admin users get 403 from all `/api/autonomous/*` routes
- [ ] A run started by user A is not visible to user B
- [ ] Existing manual pipeline still works end-to-end (smoke test on `/`, `/refine`, `/stitch`, `/docs`, `/export`)
- [ ] `npm run build` passes
- [ ] `middleware.ts` is still at the repo root
- [ ] Dark mode and mobile verified on all three new screens

### Phase 2 — Stitch MCP integration

**Scope:** `src/lib/autonomous/stitch-mcp.ts`, wire `stitch.generate_screens` into the `design` stage, add fallback to manual upload.

**Acceptance criteria:**
- [ ] When Stitch MCP is available, `design` completes without human input and `stitchExport` is populated
- [ ] When unavailable, the run pauses at `AWAITING_APPROVAL` and the manual upload at `/stitch/[projectId]` resumes it
- [ ] MCP subprocess is killed on 10-min timeout
- [ ] The user's NVIDIA key and GitHub token are never passed to the MCP subprocess (grep the spawn args in a test)
- [ ] No path traversal — returned screen files are written only under the run's temp dir

### Phase 3 — Headless coding integration

**Scope:** `src/lib/autonomous/headless.ts`, wire `headless.code` into the `code` stage behind `requireApprovalBeforeCode`.

**Acceptance criteria:**
- [ ] Run pauses at `AWAITING_APPROVAL` before spawning when the option is on
- [ ] Headless spawn runs only in a temp dir (assert by inspecting the process cwd)
- [ ] Env sanitization allowlist verified by a unit test
- [ ] Branch is always `run-<runId>`, never `main` (assert the git command args)
- [ ] Wall-clock timeout kills a hung process
- [ ] One verified end-to-end run clones and builds with `npm install && npm run build`

### Phase 4 — Verification loop

**Scope:** `headless.test`, `headless.fix`, wire into `verify`.

**Acceptance criteria:**
- [ ] Failing tests trigger up to `maxRetries` fix iterations
- [ ] Every iteration writes a `RunStage` row with `attempt: N`
- [ ] A successful verify produces a passing branch
- [ ] A failed verify (retries exhausted) marks the run `FAILED` with the failing output captured

---

## 19. Testing strategy

- **Unit:** tool dispatch map (each tool resolves to the right function), env allowlist, branch naming, quota checks, cost accumulation.
- **Integration:** `startRun` with a mocked NVIDIA client and a mocked hunter — assert Prisma rows and SSE events.
- **E2E (Phase 1):** Playwright test: start a run → wait for `DONE` → assert zip downloaded.
- **E2E (Phase 3):** local-only, not in CI. Manual verification by the owner.
- **Safety test:** a test that spawns the headless coder with a canary env var (`IDEASAPP_CANARY=secret`) and asserts it is not visible to the child process.

Existing tests must keep passing. `npm run test:detector` (27 cases) is the canary for the decision detector.

---

## 20. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| NVIDIA 200/day quota exhausted by one run | High | Per-run `maxCalls` cap (default 50); refuse to start if < maxCalls remain today; Phase 3+ monthly per-user cap |
| Stitch MCP breaks or is unavailable | High | Feature flag; `await_human_upload` fallback; run pauses cleanly |
| Headless coder deletes files or pushes to `main` | Critical | Temp-dir-only; `run-<id>` branch only; env allowlist; no token exposure; wall-clock timeout; global kill switch |
| Headless coder loops forever | High | `--max-iterations` cap; wall-clock timeout; retry cap; cost cap |
| Prompt injection via scraped Play Store reviews or HN titles | Medium | Sanitize all external text before passing to agents; wrap in `<external_content>` tags; strip instruction-like patterns |
| Run state corruption on server restart | Medium | Every stage is a DB row; resume from last `SUCCEEDED` stage on boot |
| Vercel serverless timeout (max 300s) | High | Orchestrator runs on a long-lived process — deploy a separate worker (Fly.io, Railway, or a Vercel cron that resumes). **This is the biggest unaddressed piece — decide in Phase 1 kickoff.** |
| `middleware.ts` accidentally moved | Critical | Add a CI check: `test -f middleware.ts || exit 1` |
| Existing manual pipeline regressions | High | Smoke test suite runs on every PR |
| Cost estimates inaccurate | Low | Log every call's model + tokens; surface actual cost in the run detail; admin-adjustable `costPerCallUsd` |

**The Vercel timeout is the one that will bite you.** A full autonomous run takes 10–60 minutes. Next.js API routes cap at 5 minutes on Vercel Pro. Options:
1. Run the orchestrator on a **separate long-lived worker** (Fly.io, Railway, Render) that talks to the same Postgres.
2. Use **Vercel Cron** every minute to advance a run one stage per tick (slower, but no new infra).
3. Use **Inngest**, **Trigger.dev**, or **Vercel Queues** for durable step functions.

The PRD recommends option 1 for Phase 1. The coding agent should flag this back to you before implementing — it changes the deploy topology.

---

## 21. Open questions (must be answered before Phase 1 code lands)

1. **Worker hosting.** Separate long-lived worker (recommended) vs. cron-tick vs. managed queues? This decides deploy topology.
2. **NVIDIA model for the orchestrator.** The `NVIDIA_MODEL` setting is shared. Do autonomous runs use the same model as manual, or a separate `AUTONOMOUS_MODEL` setting?
3. **Stitch export format.** Does `stitch-kit` return the same folder shape the Design page's upload handler expects? Verify in Phase 2 kickoff before committing the integration.
4. **Headless coder choice.** `headless claude-code` vs `headless cursor` vs `headless gemini`. Pick one for Phase 3, document the fallback order.
5. **Admin-only forever?** Should `/autonomous` remain admin-only, or open to all users once `AUTONOMOUS_USER_ENABLED` is set?
6. **Prompt-injection policy.** Do you want a content firewall between scraped Play Store reviews and the personas, or accept the risk with a warning?

---

## 22. Appendix — What the coding agent must do first

Before writing code:

1. Read this PRD end to end.
2. Read `README.md` and `the-tool-how-it-works.md`.
3. Read `src/lib/ai.ts`, `src/lib/auth.ts`, `src/lib/export-pack.ts`, and `middleware.ts` to confirm the integration points.
4. Confirm answers to the §21 open questions with the human.
5. Write back a **Phase 1 implementation plan** covering:
   - File-by-file changes (new files, modified files)
   - The exact Prisma migration (no schema changes to existing columns)
   - The tool dispatch map, one row per tool with the target function
   - The worker topology decision
   - The SSE event contract
6. **Wait for approval on the plan before writing code.**
7. Then implement Phase 1 only. Open a PR. Do not start Phase 2 until Phase 1 acceptance criteria are all checked by the human.

---

## 23. Definition of done (Phase 1)

A run started from `/autonomous/new` with the keyword "minimalist habit tracker" produces, with zero human interaction:

- A ranked shortlist of Play Store opportunities (`hunt` stage output)
- One chosen opportunity with a rationale (`pick`)
- An approved Living Idea Spec (`refine`)
- A Stitch export uploaded and feature coverage audited (`design`)
- All 19 documents generated and consistency-audited (`docs`)
- A build pack zip available at `/export/[ideaId]` (`export`)

…while:

- The manual pipeline still works unchanged for a non-admin account
- Every stage is visible in `/autonomous/[id]` with a full input/output/duration trail
- Pause, resume, cancel all behave correctly
- Quota and cost caps are enforced
- `npm run build` passes
- `middleware.ts` is still at the repo root
- Light and dark mode both pass on all new screens
- Mobile (375px) passes on all new screens

---

## Review notes — Ziggy, 2026-12-02 (verified against the repo at HEAD 89a42f8)

Read this before implementing. The PRD is sound overall — Phase 1 is buildable from what exists — but it gets several repo facts wrong, and two of its load-bearing dependencies don't check out.

### Corrections

1. **Admin helper is `isAdminUser(userId, email)`, not `isAdmin()`** (`src/lib/auth.ts:195`; owner check is `isOwnerEmail()`). §9's "existing `isAdmin()` helper" doesn't exist.
2. **Scan route is `/api/hunter/scans` (plural)**, not `/api/hunter/scan`. Fix the §12 tool map.
3. **`stitch-kit` is a 404 at github.com/google/stitch-kit** (checked 2026-12-02). Phase 2's core dependency doesn't exist at that path — re-source the real Stitch MCP server before Phase 2 kickoff, and verify its output shape against the upload handler.
4. **`headless` CLI shape is unverified.** An npm package named `headless` exists, but that doesn't prove `headless claude-code --prompt-file ...` works as §14 assumes. Smoke-test the CLI before Phase 3.
5. **`refine.approve` has no single endpoint.** Approval is set by the send-to-builder routes (`src/app/api/hunter/opportunities/send-to-builder/route.ts`, `.../ideas/send-to-builder/route.ts`) and the Refine page flow. The agent must map this exactly in the plan.
6. **The upload handler is `/api/uploads`** (`src/app/api/uploads/route.ts`), not a Design route. §13's "existing Design upload handler" means that route.
7. **Vercel Cron every minute isn't available on Hobby (daily only), and this repo has no Vercel crons at all.** The existing pattern is an external cron hitting a signed endpoint (`src/lib/cron-auth.ts`, the `thetool-daily-watchlist-scan` job). Option 2 in §20 should read as an external 1-minute cron ticking a signed `/api/autonomous/tick` endpoint.
8. **Don't reinvent the job queue.** `ScanJob` (`prisma/schema.prisma:150`) + `src/lib/scan-jobs.ts` already implement the pattern — status tracking, 30-minute stale sweep, owner scoping. `AutonomousRun`/`RunStage` should follow it, not start from scratch.
9. **`src/lib/intake/` is one file (`media.ts`).** The `seedIntakeId` flow in §9 needs more definition than the PRD gives.
10. **`agency-orchestrator` has no URL or version in the PRD.** Pin it before Phase 1, or write the thin stage-runner directly — it's roughly: load YAML, loop stages, write rows, enforce caps. The repo already has the pattern in `scan-jobs.ts`.
11. **Quota math:** a full run is ~47 AI calls (hunt 3 + pick 2 + refine 15 + design 8 + docs 19) — about a quarter of the shared 200/day quota (`AI_DAILY_QUOTA`, `src/lib/ai-quota.ts:7`). One run a day is fine; the §16 start-gate (refuse if fewer than `maxCalls` remain) is necessary, not optional.

### Answers to §21

1. **Worker hosting — option 2, cron-tick.** Reuse the existing external-cron + signed-endpoint pattern (one stage per tick, ~30–60 min wall-clock per run). $0, no new infra. Render free sleeps (the crash bot died on free-hours), Fly/Railway cost money or need a card. Revisit only if speed matters later.
2. **Model — separate `AUTONOMOUS_MODEL` setting**, defaulting to the current `NVIDIA_MODEL` value (`nvidia/nemotron-3.5-bolt-e4b`). Same model to start, free to diverge.
3. **Stitch format — unknown, and the cited repo is 404.** Phase 2 kickoff must first find the real MCP server and verify its output against `/api/uploads`. Riskiest open item.
4. **Headless coder — don't pick now.** Phase 3 kickoff decides after a smoke test of each CLI in this sandbox.
5. **Admin-only — yes, through Phase 2.** Open only after per-user caps exist, because runs eat the shared 200/day quota.
6. **Injection — lightweight sanitize** (strip instruction-like patterns, wrap external text). The manual pipeline already feeds scraped Play Store text to the AI, so this matches current trust; no full firewall in Phase 1.

### One-word answer (build pack vs. built app)

**Build pack only (Phase 1).** The pack is the shippable product and feeds the Builder. Phase 3 (built app) is where all the risk lives — sandboxing, secrets, pushing to GitHub from a server — and it's months of hardening.
