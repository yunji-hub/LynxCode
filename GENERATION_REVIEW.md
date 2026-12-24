# Generation and repair review — 2026-12-24

## Source verification

Compared the fetched online frontend (`auto_website_html`, `origin/online`,
`69333f00`), Java BFF (`auto_website_bff`, `origin/online`, `bb7f6b1`), and
generation service (`node_website_service`, `origin/online-ali`, `cbe0c98`).
No online branch or backend source was changed.

- The online frontend calls the Java `/api/v1/chat` endpoint through
  `src/http/api.ts`; `useChat.ts` sends generation/repair requests and consumes SSE.
- The BFF's `ChatController` authenticates, checks quotas/project state, and
  forwards generation to `http://node-service/code/generate_website_chat`.
  This is an orchestration layer, not only a byte-forwarding proxy. Some managed
  project command requests can be routed to a separately configured Docker service.
- Despite its directory/service name, the reviewed generation service is
  Python/FastAPI, not Node.js. `app/code/routes.py`, `services/website.py`,
  `llm_scheduling.py` and `common/common.py` compose context, stream model output,
  persist files and execute installation/build commands.
- Open-source LynxCode calls the configured model API from `src/lib/llm.ts`.
  It does not require the commercial Java/Python generation services. It still
  needs local execution: Electron IPC on desktop, or `exec-service` in browser
  development. “Frontend only” describes generated applications and the model
  request path; it does not mean a browser can write files or run npm unaided.

## Adaptation decisions

Reused the online approach of treating current source as authoritative, ordering
file/dependency/start actions, keeping complete file replacements, separating
finite commands from persistent previews, and feeding concrete diagnostics back
into repair. Did not import Linux container commands, automatic model scheduling,
commercial API integration, credentials, backend/database generation or remote
editor/analytics scripts.

The online `run_command` normalizes installation to a Linux `rm`/pnpm command and
startup to a production build. That behavior is inappropriate for native Windows
and macOS preview execution and was not copied. Native portable npm actions and
real subprocess exit codes remain authoritative.

## Changes

- Prompts require a real build check, coherent frontend imports/configuration,
  portable commands and targeted evidence-based repairs. They distinguish a
  passing build from correct runtime behavior or appearance.
- Start actions and `npm ci` are recognized by setup completeness checks.
  `npm start` receives the local editor integration for Vite, and explicit start
  actions/custom preview scripts can release the queue on a real preview URL.
- Invalid command chains, Unix-only environment/cleanup commands and combined
  install/start actions receive actionable failures. A prerequisite failure blocks
  preview startup while recovery commands can retry. Discarded replacement responses cancel queued commands.
- Action validation, folder creation, file saving, preview startup, HTTP execution
  failures and nonzero exits retain details in repair diagnostics. Transport
  failures do not blindly start another install that may overlap a live process.
- Missing Tailwind integration and unimported CSS entries are checked before
  completion/repair verification. Local static imports are followed, including
  CSS imports; unknown aliases are left to the compiler/runtime.
- Preview CSS load failures and repeated failures of multiple actually-used base
  layout utilities reach the repair UI. The probe does not rewrite project styles
  and is deliberately conservative; it is not a visual-design correctness test.
- Distinct preview failures are retained. A late error invalidates a previously
  passed repair. Runtime error messages must originate from the active preview
  iframe, avoiding stale frames corrupting the current diagnostic.
- npm lifecycle wrappers alone do not count as a compiler diagnosis; one verbose
  verification retry can collect the real cause before another model repair.
- An interrupted model SSE stream no longer counts as a normal completion.
  Received text is delivered before the interruption marker so completed files
  remain available. Token-limit continuation still preserves completed files.

## Model request audit

Official documentation checked on 2026-12-24:

- [Kimi model parameters](https://platform.kimi.com/docs/api/models-overview)
- [Kimi Chat Completions](https://platform.kimi.com/docs/api/chat)
- [Qwen Chat Completions](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/)
- [Qwen model specifications](https://help.aliyun.com/zh/model-studio/text-generation-model)
- [DeepSeek Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/)

Kimi K2.6's context window is 262144 tokens, counting input and output. The old
640000 request cannot enlarge that window. K2 requests now use 262144 as a
context-derived request upper bound, not a claim that 262144 visible output
tokens fit alongside input. The current Kimi API adjusts generation to remaining
context. No separate K2.6 visible-output maximum is asserted by this review.
K3 uses its documented 1048576 maximum; Moonshot-v1 uses its legacy `max_tokens`
field. Current Kimi models use `max_completion_tokens`.

Qwen retains model-specific `max_tokens` where known (the field is still accepted,
though deprecated in the current API). Added the missing Qwen3.7-Max mapping.
Unknown snapshots no longer receive a made-up 1048576 limit: the official Qwen
default is the model's maximum output. Explicit API range/context errors can
correct a request without deleting input or changing the model. Endpoint limits
are cached per URL/provider/model/mode; remaining context is request-specific.

DeepSeek V4/Flash now uses the documented `max_tokens=393216` instead of 32768.
Historical/custom DeepSeek models do not receive V4's ceiling. Kimi/Qwen use
their own documented thinking controls; ordinary generation is non-thinking,
repair/visual tasks can think, and reasoning-only models retain their required
mode. Fixed Qwen3-Coder/Instruct models do not receive an unsupported thinking
toggle. No arbitrary temperature/top_p/penalty changes are imposed on models
with fixed or model-specific sampling behavior.

No `max_input_tokens` field is invented. No model is switched automatically, no
input is silently truncated, and no output setting can guarantee a whole large
project fits in a single response.

## Verification and limits

Regression coverage includes native command failure propagation, cancelled
commands, dependency/start ordering, CSS import reachability, working/missing
layout CSS in a DOM, late preview failures, model request bodies, explicit API
limit corrections, interrupted SSE and protected output continuation.

Model tests use mocked protocol responses; they do not spend a user's API quota.
The screenshots' generated project has not been supplied as local source, so
this review does not claim that particular page's visual defects were reproduced
and fixed. Successful compilation is not a substitute for inspecting the actual
generated application.

## Follow-up: command recovery and explicit clicks

Removed an over-broad guard that treated any failed command, including later
failed startup actions, as a prerequisite for installation. Global diagnostic
flags are no longer execution gates. Startup checks preceding command/file
results; a successful recovery command supersedes an earlier command failure.
Repair verification examines current file results and the latest command before
performing the independent build check.

Explicit command clicks carry the actual action ID instead of selecting the first
matching command string. Retries reset old completion/abort state, run through
the serialized runner and hold a synchronous click lock. Content-only command
deduplication no longer silently discards legitimate retries or a new install
after package changes. A real failed install still prevents immediate startup
and its concrete cause remains in the diagnostic.

## Follow-up: repair rounds, embedded previews and complete history

- Repair requests retain an immutable array of the problem groups shown before
  the click, in addition to diagnostic text. History renders that array directly
  and stores the result for each repair round instead of regrouping one combined
  log or borrowing the result/spinner from another round.
- Removed the legacy command completion routine that fabricated installation and
  startup actions for every response and reassigned action IDs. Only commands
  actually returned by the model are scheduled. File-only repairs do not reinstall
  dependencies. Repair preview commands wait for the independent build; their
  status changes only after the real restart result. Pending command scheduling
  is included in the action barrier before verification.
- Vite wrapper configuration forces server/preview `open:false`; the editor
  plugin also disables it after CLI options are resolved, including `--open`
  inside package scripts. Embedded preview does not automatically open an external
  browser. A blocked manual startup click no longer switches to an old preview.
- Saved messages include serializable action IDs/status/error details, problem
  groups, per-round repair results and the latest diagnostics/terminal snapshot.
  Runtime changes after model output completes are saved too. Callbacks and abort
  signals are excluded. Historical actions restore their saved result; unfinished
  actions are shown as interrupted, not falsely completed.
- Opening history restores presentation without automatically replaying commands.
  The displayed command links remain available for explicit execution. Sending a
  new message keeps older messages on the read-only history parser.
- Runtime autosaves do not reapply old generated source over later user edits.
  Manual editor saves persist both the project edit record and desktop file before
  clearing the dirty flag. Closing the desktop window waits for pending editor and
  IndexedDB saves; on save failure the window stays open with an error.

Regression checks cover original three-group rendering, explicit command order,
deferred preview startup, browser-open suppression, history/new-message parsing,
manual edit persistence and close-before-save completion. A separate isolated
Chromium check writes and reloads the full message metadata through the actual
IndexedDB functions, including three groups and failed command status.

Older records without these fields remain readable, but missing historical
execution status/group boundaries cannot be reconstructed exactly. These changes
preserve available records and do not invent missing conversation content.
