# Independent semantic review

Review information retention before finalizing every nonempty run. A source ID, a matching caption count or a paragraph hash does not establish that the prose preserves meaning. The review tool creates comparison tasks and validates explicit decisions; it never supplies passing judgments.

## Prepare the exact comparison set

Finish the current input records, canonical timeline, merge accounting, narrative and original artifacts using [the run workflow](run-workflow.md). From the skill directory, run:

```sh
node scripts/review.mjs prepare /absolute/run
```

`review-queue.json` contains one task per merge input, one per narrative-eligible canonical record or gap, and one per whole narrative paragraph. Tasks include the run ID, subject ID, required checks, comparison context, referenced evidence and artifact hashes. Paragraph context includes its scene title and position.

| Task kind | Compare | Required check keys |
| --- | --- | --- |
| `merge` | Original input → canonical targets → linked paragraphs; retain all original provenance and uncertainty | `all_information_accounted_for`, `provenance_preserved`, `uncertainty_preserved` |
| `record` | Every supported canonical record/gap → its actual paragraphs | `meaning_preserved`, `details_preserved`, `qualification_preserved`, `time_and_order_preserved` |
| `paragraph` | Every claim in the entire paragraph and scene title → linked records and applicable originals | `no_unsupported_claims`, `attribution_preserved`, `no_unjustified_causality` |

Use the generated IDs, such as `merge:input-00001`, `record:r-00001` and `paragraph:p-00001`. Do not create substitute IDs or drop difficult tasks. A whole-paragraph review must inspect all wording, including connective phrases that add chronology, causality, identity or motivation beyond mapped facts.

## Review every unit without a length budget

For long sources, partition the queue into manageable groups of actual task IDs/contexts. Save decisions incrementally, retain earlier valid decisions, and apply the full current decision set. Do not omit or automatically pass tasks because the queue is large, or replace original context with a synopsis to fit a single review call. If the entire queue cannot fit one context or output, reduce the review working set and continue. Genuine hard limits that prevent further comparison leave pending/unavailable decisions and an unfinished draft.

A short paragraph can link every ID yet still be a summary. Mark `details_preserved: false` (and any other failing key) whenever a supported detail was generalized away, a dialogue turn or genuine repetition disappeared, or a concrete example/step/value/qualification was omitted. In merge tasks, fail `all_information_accounted_for` when the canonical records are already a compressed synopsis. State the exact missing information and have the writer expand the affected record/prose. Never use a target length, a minimum length or the existence of a raw appendix as proof of completeness.

## Perform the independent comparison

Have a human or AI agent independent of the narrative writer compare the supplied contexts and the referenced originals. A writer's self-check can find defects, but cannot be recorded as an independent passing decision. Reviewers must be able to inspect the relevant text/media; use `unavailable` when the comparison cannot be completed.

For every task:

1. Enumerate distinct information units in the relevant source/input, including minor details, names, quantities, units, examples, negation, qualifications and genuine repetitions. Check the canonical record and prose against those units; do not compare only a summary.
2. Check attribution and claim scope. Caption wording remains caption wording until audio verifies speech; a reported event remains attributed; a frame remains a point observation. Preserve uncertainty rather than quietly upgrading it in a title or transition.
3. Check time/order and simultaneity. Do not merge repeated occurrences or imply a sequence between simultaneous events. Check local gap notices against affected source ranges.
4. Read the whole paragraph and title for unsupported additions. Correctly retaining linked records does not permit extra unsupported sentences.
5. Record each required check and a concrete reason describing the comparison. Use `pass` only when every required check succeeds, `fail` for an identified defect, and `unavailable` when the necessary comparison cannot be made.

A valid review declaration is an auditable judgment, not a mathematical proof. A second AI agreeing with Ask does not establish original-media truth. Reviewers must inspect applicable originals for grounding; preservation of already scoped records and independent source coverage remain separate judgments. Follow [claim verification](verification.md) and [validation](validation.md).

## Record decisions

Write one JSON object per line in a decision file. Copy each task's exact `fingerprint`; use a real reviewer identifier, `kind: "human"` or `"ai_agent"`, and the truthful `independent_of_writer` declaration. Record exactly the required check keys for that task.

This example deliberately records an incomplete comparison, not an approval template:

```json
{
  "schema_version": "0.5.0",
  "id": "paragraph:p-00001",
  "fingerprint": "COPY_THE_EXACT_TASK_FINGERPRINT",
  "reviewer": { "id": "actual-reviewer-id", "kind": "ai_agent", "independent_of_writer": true },
  "verdict": "unavailable",
  "checks": { "no_unsupported_claims": null, "attribution_preserved": null, "no_unjustified_causality": null },
  "reason": "The referenced original frame could not be inspected, so the paragraph's visual assertions remain unassessed."
}
```

For `pass`, every check must be `true` and reviewer independence must be `true`. For `fail`, record boolean checks and the concrete defect. Null checks are permitted only for `unavailable`. Do not populate all tasks with `true` programmatically, approve solely because mappings exist, copy another task's reason, or describe an unperformed review as completed.

Apply and inspect the decisions:

```sh
node scripts/review.mjs apply /absolute/run /absolute/temporary/review-decisions.jsonl
node scripts/review.mjs check /absolute/run
```

`apply` replaces the current decision set with the supplied file; include all required decisions, not only the latest task. Valid `fail`/`unavailable` decisions are retained and return exit 1. Invalid IDs, duplicate decisions, stale fingerprints or malformed fields return an input error without replacing the saved set. `check` returns exit 0 only when every required task passes, or no semantic task exists; missing/failed/unavailable decisions return a failed or pending result.

## Repair and freshness

Fix defects in the original-to-canonical accounting or narrative, keeping the immutable raw sources. Prepare the queue again and repeat the affected comparisons. Source bytes, record text, mappings, paragraph wording, scene title and order are part of task fingerprints; changing them invalidates the affected old decisions. The integrated gate rebuilds expected tasks from current files, so editing the queue or reusing an old approval cannot bypass freshness checks.

Missing, failed, unavailable, duplicate, unknown or stale decisions prevent a finalized deliverable. A zero-claim blocked run has `semantic_review: not_applicable`; do not create fake review tasks or pass records for it. A meaningful run needs complete independent review even when its source coverage is `partial`.

Once current checks pass, use `finalize-run.mjs` and `validate-run.mjs` as described in [validation](validation.md). Full source coverage is additionally required for `verified-within-scope`; passing semantic review alone does not measure source recall or upgrade a caption-only/sampled run.
