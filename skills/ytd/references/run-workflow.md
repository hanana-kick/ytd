# Executable run workflow

Use Node.js 18+; every bundled command uses built-in modules. Run commands from the `ytd` skill directory. The scripts manage files and checks; the agent still collects source material, inspects video/audio, writes prose and obtains an independent review.

## Contents

- [Initialize and resume](#initialize-and-resume)
- [Import original captions](#import-original-captions)
- [Reserve and reconcile Ask](#reserve-and-reconcile-ask)
- [Record source observations and merge inputs](#record-source-observations-and-merge-inputs)
- [Write narrative input](#write-narrative-input)
- [Review, finalize and validate](#review-finalize-and-validate)
- [Run files and ownership](#run-files-and-ownership)

All JSON examples below are synthetic field examples. Replace source values, observations and UI text with material actually obtained; they are not evidence about a real video. Save command input files in OS temporary storage. Use the returned absolute run path for all later operations; never put a new run in the repository or skill installation.

## Initialize and resume

Save `init.json` using the current environment's temporary-file facility:

```json
{
  "schema_version": "0.5.0",
  "video_id": "DEMO0000001",
  "source_url": "https://www.youtube.com/watch?v=DEMO0000001",
  "title": null,
  "channel": null,
  "upload_date": null,
  "description": null,
  "duration_ms": 12000,
  "language": "ko",
  "caption_track": { "id": "ko-manual", "language": "ko", "type": "manual" },
  "settings": { "chunk_ms": 600000, "overlap_ms": 120000, "coverage_cell_ms": 60000, "max_extra_ask_attempts": 2 }
}
```

Use an actual source URL or video ID. Save an acquired description unchanged. `upload_date` is `YYYYMMDD` or null. Discover the selected track before creating a caption run; if none is accessible, use null for all three track fields. For unknown duration, use `duration_ms: null` and a concrete `duration_unknown_reason`; no fictitious windows are created. Establishing duration or changing the selected track later requires a new run or explicit migration.

```sh
node scripts/run.mjs init /absolute/temporary/init.json
```

The JSON result contains `run_directory`, `run_id`, `primary_chunks` and `coverage_cells`. `init` uses atomic unique directory creation under `os.tmpdir()`, normally `/tmp/ytd-VIDEO_ID-SUFFIX/` on macOS/Linux or the system temporary directory on Windows. It initializes windows, seven-category coverage cells and empty ledgers. It does not collect source evidence or create narrative claims.

For the remaining shell examples, set `YTD_RUN` to that exact `run_directory`. Use the equivalent variable assignment on your platform, or substitute the quoted absolute path directly. The original init input can also serve as the expected identity for resumption:

```sh
YTD_RUN='/absolute/path/returned/by/init'
node scripts/run.mjs status "$YTD_RUN"
node scripts/run.mjs resume "$YTD_RUN" /absolute/temporary/init.json
```

Resume checks schema, video, duration, language, selected track and settings. It does not silently migrate changed input. Keep manager-owned identity hashes unchanged. Each command uses a run lock and recovers its own interrupted checkpoint before proceeding. Do not delete a lock until its owning process is known to have stopped; preserve the run if recovery reports conflicting files.

## Import original captions

Save the actual selected track in `caption-input.json`. Times are integer milliseconds. Preserve genuine duplicates and multiline text. IDs may be omitted on first import; the manager assigns stable `cap-00001` IDs without changing existing IDs.

```json
{
  "track": { "id": "ko-manual", "language": "ko", "type": "manual" },
  "complete": true,
  "captions": [
    { "id": "cap-00001", "start_ms": 1000, "end_ms": 3000, "text": "지름은 10cm이다." }
  ]
}
```

```sh
node scripts/run.mjs import-captions "$YTD_RUN" "$YTD_RUN/caption-input.json"
```

Use `complete: true` only after obtaining and inspecting the entire selected track; an empty complete track proves no cue in that track, not silent audio. A partial import must say `complete: false`. An unknown cue end remains null and is assigned to windows/cells by its start point; it is not extended across the video.

The command preserves the import and normalized track artifacts, registers `caption_track` and cue evidence, and updates caption coverage. An identical re-import is idempotent; changing the imported source or normalized captions is rejected. A complete empty track is distinct from no accessible track. Unknown-duration runs cannot import captions.

## Reserve and reconcile Ask

For each primary window, collect provisional records and compose the full [primary cross-check prompt](ask-protocol.md). Use the window IDs/bounds from `status`; do not create a separate primary request for each category. Save `ask-request.json`:

```json
{
  "window_id": "chunk-00001",
  "kind": "primary",
  "prompt": "Examine only 00:00:00–00:00:12, exclusive end. Provisional note: the selected caption at 00:00:01 says 지름은 10cm이다. Cross-check for omissions and discrepancies in dialogue, events, speakers, actions, visuals, on-screen text and sounds, including minor details and repetitions. Give supported times, distinguish observation from inference, and state inaccessible categories or truncation without a fixed item count."
}
```

```sh
node scripts/run.mjs ask-start "$YTD_RUN" "$YTD_RUN/ask-request.json"
```

The returned `id`, such as `ask-00001`, reserves one attempt. It does not send a message. Follow [browser handling](browser.md), read back the exact input, submit once and capture its paired response. Then save `ask-result.json` using the actual sent prompt and response, including original links and line breaks:

```json
{
  "attempt_id": "ask-00001",
  "submitted": true,
  "prompt": "Examine only 00:00:00–00:00:12, exclusive end. Provisional note: the selected caption at 00:00:01 says 지름은 10cm이다. Cross-check for omissions and discrepancies in dialogue, events, speakers, actions, visuals, on-screen text and sounds, including minor details and repetitions. Give supported times, distinguish observation from inference, and state inaccessible categories or truncation without a fixed item count.",
  "reply": "The exact captured reply.",
  "session_id": "recorded-session-id",
  "input_verified": true,
  "result": "response"
}
```

```sh
node scripts/run.mjs ask-finish "$YTD_RUN" "$YTD_RUN/ask-result.json"
```

For verified input, the actual prompt must match the reserved prompt except line endings. `result` is `response`, `truncated`, `error` or `no_access`. An error/access failure without reply uses `reply: null` and a concrete `reason`. A truncated response is retained and requires source work for the unprocessed range.

If submitted input was corrupted, preserve it with `input_verified: false`; supply `actual_scope: {"start_ms": ..., "end_ms": ...}` only when recoverable, otherwise `actual_scope: null`. The intended scope remains in separate fields. A null actual scope never counts as a verified response or observed range.

If the message was definitely not sent, reconcile with `{"attempt_id":"ask-00001","submitted":false,"reason":"Observed reason it was not sent."}`. Do not add fabricated prompt/reply/result fields. On interruption, inspect `status` and the UI before reconciling; a reservation alone cannot justify either another submission or a guessed cancellation.

For an observed quota error, set `quota_limit: true` and the captured reason in that attempt's result; a global account/feature blocker uses `global_no_access: true`. Both can accompany a documented unsubmitted cancellation. If no attempt is reserved and the UI blocks Ask before submission, save `ask-blocker.json` and disable the route:

```json
{ "kind": "quota", "reason": "Exact observed usage-limit message and affected session." }
```

```sh
node scripts/run.mjs disable-ask "$YTD_RUN" "$YTD_RUN/ask-blocker.json"
```

Use `kind: "no_access"` for an actual absent feature/account blocker. A refusal about one modality alone does not disable the entire route. Preserve captured UI details with the blocker. After quota, no retries, reset waits or session/account switches are permitted in this run; remaining unsubmitted primary windows become `skipped_quota` while other source work continues.

Only a concrete unresolved defect justifies another request. Set `kind: "followup"`, `category`, smaller `start_ms`/`end_ms` within its parent window, and `reason`. The manager enforces two submissions per identical interval/category and the run-wide extra budget. Unreconciled reservations conservatively consume budget and block another send. Repeating the identical `ask-finish` result is idempotent; changing a completed interaction is rejected.

## Record source observations and merge inputs

Use [extraction](extraction.md) and [verification](verification.md) to save original captures/logs under `evidence/`, register them in `evidence.jsonl`, and update actual `coverage.jsonl` statuses. Keep all seven rows for every generated cell. Source IDs, observation modes and concrete notes must describe the actual inspection; Ask commands change query accounting, not observed coverage. Preserve manager-created caption and Ask entries.

Artifacts use run-relative paths. `evidence/caption-track.json#cap-00001` selects exactly one source record; traversal, missing files, ambiguous fragments and symlink escapes fail validation. Store media and observation logs separately where available, using `media_artifact` for the retained media reference. When distinct, the renderer links that media beside the log artifact and preserves the log text. A log describing an inspection is not itself proof that the video/audio was actually inspected.

Save original candidate records as JSONL in `chunks/`, with globally unique input IDs. Every file there must be JSONL; keep media elsewhere. Use the [timeline schema](../assets/timeline.schema.json), including real parent `window_ids`. A caption-supported input record can have this shape:

```json
{
  "schema_version": "0.3.0", "id": "input-00001",
  "scope_start_ms": 0, "scope_end_ms": 12000,
  "start_ms": 1000, "end_ms": 3000,
  "time_precision": "exact", "temporal_basis": "source",
  "type": "dialogue", "assertion_kind": "caption_text", "speaker": null,
  "content": "자막에는 지름이 10cm라고 적혀 있다.", "original_text": "지름은 10cm이다.",
  "origin": "caption", "verification_status": "unverified",
  "verification_evidence_ids": [], "source_ids": ["cap-00001"],
  "caption_ids": ["cap-00001"], "window_ids": ["chunk-00001"]
}
```

The display above is formatted for reading; serialize each record on one JSONL line. Caption-only admission preserves track wording without certifying audible speech or identity. Apply [merging](merging.md) and save canonical records in `timeline.jsonl`; a retained single input may keep the same fields with canonical ID `r-00001`. Every canonical record must be reachable from an input mapping. Every input must have exactly one merge-map entry, including unresolved or superseded records:

```jsonl
{"input_record_id":"input-00001","canonical_ids":["r-00001"],"disposition":"retained","reason":"The single caption observation is retained without removing details."}
```

Supported corrections must retain original provenance. Gaps use explicit timeline `type: "gap"`, `origin: "gap"`, `verification_status: "unavailable"`, affected scope and reason. Keep uncertainty/contradiction records in the canonical ledger even when withheld from factual prose. These examples demonstrate one record; they do not account for the remaining source ranges or categories.

## Write narrative input

Use the incremental writer for the full record; `init` does not invent narrative. Follow [writing](writing.md), including the mandatory no-length-target policy. After canonical records are ready, inspect the current work and select the earliest unlinked records:

```sh
node scripts/writing.mjs status "$YTD_RUN"
node scripts/writing.mjs next "$YTD_RUN" 32
```

The output contains `mapping_only: true`, pending/linked/required counts, next records in canonical order and diagnostic prose length. The optional positive integer limits the input work set only; it is not an output-length or total-batch limit. Choose a smaller work set when the current model, context, tool call or answer budget cannot faithfully express the entire set. Read full applicable evidence, not just a synopsis.

Write a temporary `batch.json` with the new completed scene/paragraph objects. Use stable ASCII scene/paragraph IDs and chronological scene order. The first batch starts the narrative if it does not exist; the following is a one-record shape example, not a target for the actual prose length:

```json
{
  "schema_version": "0.5.0",
  "scenes": [
    {
      "id": "scene-00001", "title": "지름을 설명하는 대목",
      "paragraphs": [
        { "id": "p-00001", "text": "자막에는 지름이 10cm라고 적혀 있다.", "timeline_ids": ["r-00001"] }
      ]
    }
  ]
}
```

Save the completed batch, then append it atomically under the existing run lock:

```sh
node scripts/writing.mjs append "$YTD_RUN" /absolute/temporary/batch.json
node scripts/writing.mjs next "$YTD_RUN" 32
```

Repeat these operations until every required record/gap is represented in the actual prose. Keep the last scene's ID and exact title when appending further paragraphs to that same scene; create a new scene only for a real change of topic/event. The append command preserves old paragraphs and validates unique IDs/references; it does not write prose automatically or verify its meaning. Never regenerate the whole accumulated `narrative.json` through a model response. A split within an oversized record must be completed and checked before treating it as written; retain incomplete local work and the record ID as a temporary checkpoint. For corrective insertion into earlier scenes, edit the relevant paragraphs in place and re-review. No fixed number of passes: continue for the actual material in the 20-minute, hour-long or five-hour source.

```sh
node scripts/writing.mjs check "$YTD_RUN"
```

Require `ok: true` before semantic review, but it means all eligible records/gaps have links, not that the prose contains all their details. An old summary with all IDs attached must still be expanded and independently reviewed. Map all supported records and local gap notices to actual paragraphs. Do not link unsupported Ask/inference claims as rendered facts. For a blocked run with no recoverable content, explicitly create `narrative.json` with `{"schema_version":"0.5.0","scenes":[]}` and preserve the actual blocker in metadata/coverage; the renderer supplies `기록 불가`.

If a hard overall execution limit interrupts writing, preserve all completed portions and the exact pending records/ranges with the run path. On resumption, use the status/next commands plus the incomplete-record checkpoint. An incomplete writing run is an unfinished draft; it is not a valid source-partial final record.

The renderer surrounds exact paragraph text with paired `ytd:paragraph` markers and derives `document-map.jsonl`, including paragraph IDs, anchors, dispositions and text hashes. Do not hand-edit generated mappings or hide extra claims in headings. Source/text/order changes require renewed affected semantic decisions.

## Review, finalize and validate

Follow [semantic review](semantic-review.md) before finalization. The prepared queue is a comparison task list, not a pass report:

```sh
node scripts/review.mjs prepare "$YTD_RUN"
```

An independent reviewer compares the queue contexts and referenced originals in as many manageable batches as necessary, then saves actual decisions to a temporary JSONL file. Read only the current task group rather than passing the whole queue to a context-limited reviewer. Preserve the results of every task and apply the complete decision set, never a sample or a summary of the judgments. Apply and check those decisions:

```sh
node scripts/review.mjs apply "$YTD_RUN" /absolute/temporary/review-decisions.jsonl
node scripts/review.mjs check "$YTD_RUN"
node scripts/finalize-run.mjs "$YTD_RUN"
node scripts/validate-run.mjs "$YTD_RUN"
```

Require `ok: true` from both final commands. `finalize-run` assembles a candidate in memory, checks the run and current reviews, then writes document/mapping and validation reports. Failed checks leave any earlier document as a stale draft and report the errors. `validate-run` rechecks the saved result without replacing outputs. Exit 0 is gate success, 1 is failed validation, and 2 is invalid input or I/O failure. A valid `partial` document is deliverable with its stated limits; a missing/failed/stale semantic review is not a valid partial completion. A zero-claim blocked run reports `semantic_review: not_applicable`.

`render-document.mjs`, `check-document.mjs`, `check-timeline.mjs` and `audit.mjs` are useful diagnostics; none substitutes for this sequence. The renderer can assemble an explicitly provisional partial document before review, but never declares source completeness on its own. Read [validation](validation.md) for status interpretation and recall limits.

## Run files and ownership

| Files | Writer and purpose |
| --- | --- |
| `metadata.json`, `plan.json`, `ask-attempts.jsonl` | Run manager; `0.5.0` identity/settings and durable Ask accounting. Preserve hashes and stop state. |
| `captions.jsonl`, original caption/Ask artifacts | Import/Ask commands; preserve original strings, IDs and timing. |
| `evidence.jsonl`, `evidence/` | Manager and source collector; `0.3.0` registry plus actual immutable artifacts. |
| `coverage.jsonl` | Manager initializes; collector updates real observation state; query status remains separate. |
| `chunks/**/*.jsonl`, `timeline.jsonl`, `merge-map.jsonl` | Collector/merger; immutable input observations, canonical `0.3.0` records and complete accounting. |
| `narrative.json` | Writer; `0.5.0` scene/paragraph text and record links. |
| `review-queue.json`, `semantic-review.jsonl` | Review tool and independent reviewer; `0.5.0` tasks/decisions bound to current inputs. |
| `document.md`, `document-map.jsonl`, `unverified.md` | Finalizer; readable archive, actual paragraph mapping and unresolved/rejected ledger. |
| `validation.json`, `validation.md` | Finalizer; integrated results, errors, coverage limits and reproducibility fingerprints. |

Checkpoint source collection and narrative work with normal filesystem tools while no run command is active. Do not rewrite immutable artifacts to repair a failing check. Preserve old runs during migration; old `directly_verified` flags require original-source rechecking. Export the final document together with required relative artifacts when persistence or publication is requested.
