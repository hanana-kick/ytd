# Validation and completion

Validate the pipeline, not just the final prose. Record both numerator and denominator and the definition of each metric. Unknown denominators are `unknown`, not zero or 100%.

## Collection

- Confirm planned half-open intervals cover `[0,D)` without gaps. Report planned coverage separately from successfully queried coverage and evidence-confirmed coverage. Union intervals per category; never sum overlapping windows as if they were disjoint.
- Each planned window/category must have a status and evidence or an explicit limitation. Check truncated answers, inaccessible modalities, unknown time ranges and unsupported details. Queries are not evidence that each frame/audio instant was inspected.
- Check original captions by stable ID, source text, timestamps and language. Distinguish caption-track availability, track coverage, and coverage of actual audible speech. Caption segments alone do not prove all spoken words were captured.
- Check merged provenance and accounting: every input record is mapped or explicitly unresolved. Conflicts remain visible until verified. Check duplicate matches versus genuinely repeated events.

## Document

- Count supported canonical timeline records represented in the document / supported canonical timeline records. Target 100%. Verify details, not just ID links. Report unresolved record counts separately.
- Count supported caption IDs represented faithfully / supported caption IDs. Target 100%. For authorized full reproductions, retain original speech wording and order (or a faithful translation with original evidence retained). Do not treat a broad summary as a match.
- Check chronological sequence, simultaneity, speaker attribution, numbers, qualifiers, translations, missing sections and fabricated additions. Target zero introduced errors and zero duplicates caused by overlap.
- Re-read sections against timeline evidence and repair defects. Revalidate the affected sections. Keep any unavailable/conflicting items in `validation.md` and relevant document sections.

## Source recall (research)

Actual source-to-document recall requires independently annotated ground truth from the authorized source. Define the reference information units before comparing methods. Measure correctly recovered units / reference units; report false positives, timestamp error and category-specific recall. Count visual/audio access limitations. If no independent reference exists, report actual source recall as unknown; self-review by the same Ask model or agent is not independent ground truth.

Use a fixed set of permission-cleared videos when evaluating window sizes (e.g. 1, 3, 5, 10 minutes) and overlap ratios (10%, 20%, 30%). Compare per-category recall and precision, boundary errors, time and query counts. Do not optimize for compression or final document length.

## Status

- `verified-within-scope`: all supported evidence faithfully represented, all requested categories assessed against an adequate source, no unresolved known gaps; specify what was independently verified. This does not imply sensory equivalence or exhaustive source recall.
- `partial`: some intervals/categories unavailable, some evidence unresolved, or supported records not fully rendered. List affected ranges and the reason.
- `blocked`: source access/rights or required capabilities prevent meaningful processing.

Use `validation.md` to report status, scope, settings, source methods, coverage metrics, conflicts, known gaps, and independently verified or unknown source recall. Never claim complete source reconstruction merely from processing all chunks.
