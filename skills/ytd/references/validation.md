# Validation and completion

Use the integrated finalization gate for every deliverable. Structural consistency, semantic preservation and original-source coverage are separate results; none establishes unmeasured source recall.

## Required finalization

Complete the [run workflow](run-workflow.md), including the incremental writing check (`node scripts/writing.mjs check /absolute/run`) and an independent [semantic review](semantic-review.md) of current inputs. Writing check success establishes mapping coverage only. From the skill directory, run:

```sh
node scripts/finalize-run.mjs /absolute/run
node scripts/validate-run.mjs /absolute/run
```

Both commands must exit 0 and return `ok: true` before delivery. Node.js 18+ is required; a manual inspection is not an equivalent integrated pass. `finalize-run` checks a candidate assembled in memory, then writes the exact document, generated mappings and validation reports. It does not trust a manually assigned completion status. `validate-run` rechecks the saved result without replacing outputs. Exit 1 means a failed gate; exit 2 means unreadable/malformed input or another execution failure.

On failure, read `validation.json`/`validation.md` and the command errors, repair the recorded defects, repeat affected semantic decisions, and rerun both commands. A previous `document.md` can remain on disk after failure and is a stale draft, not the newly validated deliverable. Keep originals unchanged; do not repair a mismatch by editing raw evidence to fit the prose.

## What the gate checks

| Layer | Required checks |
| --- | --- |
| Run identity and plan | Video, duration, track, language, settings, schema/hashes and complete primary-window plan. |
| Ask accounting | Exactly reconciled reservations/submissions, actual captured interactions, per-scope and run-wide budgets, primary outcomes and persisted quota/access stop. |
| Source artifacts | Safe run-relative references, existing files, unambiguous record fragments, immutable caption imports and agreement between saved interactions and registry. |
| Merge accounting | Every input record and canonical target accounted for; provenance and caption IDs retained; supported correction for supersession. |
| Actual document | Deterministic assembly from current narrative and saved evidence; exact generated mappings, paragraph markers/hashes and mandatory [archive format](document-format.md). |
| Semantic decisions | Independent, complete, current decisions for all merge inputs, supported records/gaps and whole paragraphs, including scene titles. |

The finalizer preserves original caption strings/counts, descriptions, actual prompts/replies and textual observation logs. Compare necessary source-media contents with the original as part of collection/review; no bundled command watches or hears the artifacts. A hash proves which bytes a declaration refers to, not whether the declaration is true.

`document_format`, `semantic_review`, `source_review`, overall `ok` and source-completion `status` have different meanings. `document_format: passed` may coexist with an integrated failure, such as a missing semantic decision. Missing/failed/unavailable/stale review prevents delivery even when source coverage is already declared partial. A run with no review subjects reports `semantic_review: not_applicable`; do not synthesize a passing review for empty data.

## Length-independent narrative completion

The final artifact has no fixed character, word, token, scene or page target. The integrated report includes actual narrative character/paragraph counts and counts of required, linked and pending canonical records; these are diagnostic metrics, not length quotas or evidence of semantic retention. Pending eligible records or local gap notices prevent finalization. Linking all IDs to a short overview does not satisfy the independent comparison.

Compare all supported source information with canonical records and actual prose, not with the evidence appendix or a high-level summary. Inspect each scene's beginning, middle and end through all of its records, including dense and seemingly incidental material. Reject any loss imposed to fit a model's context/output budget, and repair by writing additional paragraphs from smaller source work sets. No minimum word count, padding, fixed source-to-output ratio, or universal length threshold. If a five-hour record is as short as a 20-minute record, investigate actual missing information rather than declaring failure merely on length.

An overall execution limit that leaves collected records unwritten or semantic tasks unreviewed is a writing/review blocker, not a source-coverage exception. Preserve the completed portions and pending IDs/ranges and report an unfinished draft with its resumable path. A valid source-`partial` result is permitted for unavailable source modalities/ranges only after all collected information has passed the mandatory gates.

## Source coverage and measurements

Keep [chunking's](chunking.md) disjoint seven-category coverage cells separate from overlapping collection windows. Record the actual observation `status`, `mode`, evidence IDs and concrete notes for every row. The primary Ask fields belong to `plan.windows`; query accounting does not turn a sampled/unavailable coverage row into continuous observation.

| Measure | Definition and limit |
| --- | --- |
| Planned range coverage | Union of planned ranges ÷ video duration; establishes scheduling. |
| Submitted query coverage | Union of actual submitted ranges ÷ duration; establishes requests, including unsuccessful ones. Unknown corrupt-input scope stays unknown. |
| Original-source review coverage | Union of actually inspected intervals, separately by relevant video/audio category ÷ duration. |
| Frame sampling | Count and actual point timestamps; do not fill the time between samples. |
| Caption track coverage | Acquired cues and completeness of the selected track; a complete empty track is not proof of silent audio. |
| Collected-information preservation | Faithfully rendered supported information ÷ supported information collected; requires semantic comparison, not just ID matches. |
| Source recall | Correctly recovered reference units ÷ independently annotated source units, only for that reference's scope. Without a denominator, report `unknown`. |

Clip intervals to the source and use their union; never sum overlaps. An accessible player, timestamp link or model assertion of video access is not observed coverage. Preserve each unavailable range/category and its reason. A zero-item set does not imply 100% recall.

Inspect original ranges beyond Ask's candidate timestamps. Verify claims with the appropriate source modality and precision, as specified in [verification](verification.md). Preserve actual repeated occurrences, negation, qualifications, identities, units and simultaneity. Treat a narrated past event as an attributed statement. Keep conflicts/unassessed claims in evidence and material gaps at their chronological locations in prose.

## Primary Ask pass

Account for every primary window: submitted request, actual response/failure, or concrete persisted quota/access skip. Report total primary windows, submitted windows/interactions, valid replies, corrupt/failed attempts and skipped ranges/reasons. A refusal is not an observation, an unsent skip is not an interaction, and a response does not certify source completeness.

Verify that no further request occurred after the quota stop. Do not re-query merely to clear a validation warning. Quota alone does not prevent a fully supported source result if original inspection suffices; missing original modalities or sampled coverage still requires partial status. An unfinished or silently omitted primary pass is a workflow error.

## Status and delivery

The finalizer writes `validation.json` and readable `validation.md`, including source identity, gate results, counts, missing coverage, errors and fingerprints. Inspect these reports before delivery. Preserve `source_recall: unknown` unless an independent benchmark supplies a stated denominator; a benchmark of a few sample points does not change full-video recall.

| Status | Meaning after the mandatory gate passes |
| --- | --- |
| `verified-within-scope` | All requested source ranges/categories are backed by actual applicable inspection at stated granularity, supported records survive into prose, and no known unresolved conflicts/gaps remain. Semantic and integrity gates pass. |
| `partial` | Collected information has passed preservation review, but source ranges/modalities are unavailable, sampled or unresolved. This includes caption-only documentation of a full video. |
| `blocked` | Meaningful collection was prevented by access, scope or capability limits; retain the concrete blocker and any completed work. |

Status alone does not indicate deliverability: an error result may also say `partial` or `blocked` while `ok` is false. Return the record as finalized only when both final commands pass. Otherwise identify the unfinished draft and actual errors. When publishing to an authorized Notion destination, validate before writing and inspect the resulting quote/heading/paragraph/code-block hierarchy afterward.

## Diagnostic and legacy commands

Use these for focused diagnosis while editing; their success does not replace the integrated gate:

```sh
node scripts/check-document.mjs /absolute/run
node scripts/check-timeline.mjs /absolute/run/timeline.jsonl /absolute/run/evidence.jsonl
node scripts/audit.mjs /absolute/run
```

`check-document` compares format, captions and prompts; `check-timeline` checks record/evidence contracts; `audit` checks legacy whole-run structural accounting. They cannot independently judge media truth or prose meaning. The integrated report retains `structural_only: true` to disclose that code validates structure and declared reviews, not perceptual correctness. Run `audit-v0.2.mjs` only on preserved v0.2 runs; migrate explicitly and recheck original evidence before using new contracts.
