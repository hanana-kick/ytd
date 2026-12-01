# Temporal chunking

## Plan the original timeline

Use integer milliseconds for machine-readable times and display the source's supported precision. Let `D` be video duration, `C` window duration and `O` overlap. Require `D > 0`, `C > 0` and `0 <= O < C`.

```text
start = 0
while start < D:
    end = min(start + C, D)
    emit [start, end)
    if end == D: break
    start = start + C - O
```

The defaults are 600 seconds with 120 seconds overlap: `[00:00,10:00)`, `[08:00,18:00)`, `[16:00,26:00)`. A 27-minute video finishes with `[24:00,27:00)`; a video no longer than one window produces one window. Do not add a one-second offset or emit another window after reaching `D`. For a live source, first establish a bounded snapshot/end time.

Create all parent windows in `plan.json` before collection, with stable IDs, absolute bounds, category coverage, source/session settings and checkpoint state. A window is a collection scope, not an event duration. Retain the original caption/event times across boundaries.

## Disjoint coverage ledger

Create `coverage.jsonl` with separate, nonoverlapping cells `[0,60000)`, `[60000,120000)`, continuing to `D`. The last cell ends at `D`. Set `metadata.coverage_cell_ms` to 60000 unless overridden. These cells account for work across the whole source; they are not extra Ask requests and do not replace overlapping collection windows.

For each cell, include all seven categories: `captions`, `events`, `speakers`, `actions`, `visual`, `on_screen_text`, `non_speech_audio`. Every row contains `start_ms`, `end_ms`, `category`, `status`, `mode`, `source_ids`, and nonempty `notes`. Keep `query_status` separately; use `not_used` for direct collection.

- `status`: `pending`, `collected`, `partial`, `unavailable`, or `failed`; this describes collection/observation progress, not receipt of an Ask response.
- `mode`: `none`, `ask_only`, `caption_track`, `sampled`, or `continuous`; preserve how information was obtained.
- Link actual source observations and limitations. The cell's planned bounds do not extend any linked frame or interval. A frame sample is a point; a collected Ask answer is not a fully observed cell.

Independently inspect each cell using the relevant available original source, including times not proposed by Ask. Add newly discovered information to the timeline. Mark unavailable or unresolved categories explicitly, even if the other categories succeeded. Caption gaps do not prove speech absence; distinguish a fully read track with no cue from an incompletely obtained track. Keep actual observed intervals/points in the plan and source registry.

## Refine where detail is missing

Use these provisional settings; they are workflow defaults, not measured optimal values. User-supplied settings take precedence.

| Level | Window / overlap | Purpose |
|---|---|---|
| Parent | 600 s / 120 s | Organize caption collection and context/candidate discovery. |
| Detail | 60 s / 12 s | Resolve dense material, incomplete answers or category-specific gaps. |
| Fine | 30 s / 6 s | Inspect a remaining local ambiguity, transition, short action or text display. |

Apply the same half-open algorithm within the affected parent's bounds, adding the parent's start offset. Each child stores its parent ID. Refine only unresolved ranges/categories; reuse already checked evidence. Preserve the union of the parent range with no gaps. Do not assume one detail per minute or sample frames as a substitute for observing an interval.

Default refinement stops after the fine level. Inspect a shorter event directly when needed and technically supported, recording the exact source range. Do not create unbounded recursive Ask requests. If the finest attempt cannot recover the missing information, record the gap and continue with other ranges.

## Bound requests and failures

- Schedule one combined Ask cross-check for every primary window, even with complete captions or direct observations. Record `primary_ask_status`, `primary_ask_attempts` and `primary_ask_evidence_ids` in each primary window in `plan.json`; initialize to `pending`, zero, and an empty array. One submission is the normal budget; do not automatically submit separate questions for each category or child window. Optional calibration questions do not satisfy the pass for a different primary scope.
- Allow at most two submitted Ask attempts per identical interval/category (including the combined `cross_check` category), including invalid-input submissions. Additional submissions and child-window questions are exceptional, only to resolve a specific defect while Ask remains available. Save attempts and their relationships.
- If an answer is cut short, request the unprocessed remainder at a smaller scope, retaining the stopping point. If it is vague, narrow the question/category or refine one level. A generic overview does not finish the window.
- If the tool explicitly lacks the requested modality, do not subdivide every parent just to ask the same unavailable question. After a second valid probe confirms no access, suspend that Ask category for this video/session; retain the combined primary pass for other available categories. Mark remaining scopes unassessed with the limitation; this is not evidence that those scopes contain nothing.
- On an explicit usage/rate/quota limit, disable all further Ask submissions for the current run, including retries and refinement. Preserve the original limit/error; distinguish an attempted error from an unsubmitted request. Mark all remaining unsubmitted primary windows `skipped_quota` with a reason and reflect skips in relevant coverage rows without overwriting earlier successful query evidence. Do not wait, retry the limit or switch accounts/sessions. Process every remaining window via available sources; persist the disabled state in checkpoints so ordinary resumption cannot repeat the calls.
- On an absent feature or account/access block, stop that Ask route and mark affected unsubmitted primary windows `no_access` with the reason. Continue other collection. Do not silently opt out of an available Ask pass.
- Checkpoint after each attempt and child window. Resume only when video ID, duration, track, settings and evidence provenance still match; otherwise create a new run or explicitly reconcile the change.

## Track queries separately from observations

For each window/category, record query status, observation status, attempts, evidence IDs, observed points/intervals and unresolved ranges/reasons. Suggested query states are `pending`, `responded`, `truncated`, `no_access`, `invalid_input`, `error`, `skipped_quota`, `not_used`. Use `skipped_quota` only for unsubmitted queries after an explicit limit; it is neither a response nor evidence of missing source facts. `not_used` applies to direct-only categories/optional follow-ups, not silently omitted primary passes. A quota skip alone does not make independently observed coverage incomplete. Suggested observation states are `unassessed`, `partial`, `checked`, `unavailable`.

`responded` means a response was received; it does not mean source information was recovered. `checked` means the stated source/category/range was actually inspected, with evidence and limitations recorded; it does not certify that every possible information unit was noticed. Record an empty observation only after checking the relevant source modality.

Union observed intervals separately for each category, avoiding double-counting overlap. Retain frame captures as points: eight checked frames do not cover eight intervals or the time between frames. Caption-track coverage is separate from audio coverage. A parent's completion depends on its unresolved children, not on its own response status.

## Evidence display bins (not collection windows)

The final caption appendix uses fixed, disjoint 600,000-ms bins starting at zero, regardless of the collection-window or overlap setting. Assign each original caption exactly once by its start time, preserve full source strings and IDs, and count each bin and the total. See [mandatory document format](document-format.md) for H4 and row syntax. These bins are only an output presentation rule; do not change overlapping collection windows, Ask requirements or audit cells.

## Preserve boundary information

Assign caption segments to every intersecting window using one stable original caption ID. Preserve the complete source string and original times; do not clip words or duplicate the eventual utterance. When a caption has only a start, keep its end unknown; the next start may be an estimated analysis bound, never an observed end.

Keep continuing actions, simultaneous events and distinct repetitions. Match overlapping observations during merging rather than deleting similar text during collection. If an answer includes out-of-range information, retain its original provenance as out of scope and recheck the correct range; never move or clip its event time merely to fit the query.
