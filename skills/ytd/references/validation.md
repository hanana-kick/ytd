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

## v0.2 accuracy gates

- Check all seven categories in canonical 60 s coverage cells independently of overlapping root windows. Report cells collected by mode (continuous, sampled, caption_track, ask_only, unavailable); do not equate Ask success or sampled frames with continuous source access. Report sampled instants and gaps.
- Verify that each accepted atom links to independent evidence of the right modality and source video, not just a plausible timestamp. Match visible objects/text to frame evidence; actions to sequence; non-speech audio to audio; reported statements to caption/audio. Verify caption wording and attribution separately. Count unsupported atoms kept out of confirmed prose and direct observations missed by Ask but added through source inspection.
- Require a documented reason for unresolved/rejected claims and explicit gaps. Cross-check input prompt vs posted prompt and matched response. Compare requested target vs actual player clock. Never rely on Ask's self-reported capabilities.
- Keep `unverified.md` and the verification fields in the canonical timeline; compare every supported record and caption against the prose, and check that unverified/rejected records were not asserted as facts. Run the optional Node structural gate or manually apply the same rules. Do not treat structural success as semantic success.
- Distinguish candidate precision (verified complete candidates / candidates checked), atom-level supported/rejected/unknown counts, admitted-fact precision on independently checked output, source recall against independent ground truth, and document retention of accepted facts. Report both yield and unknowns; excluding unknowns is not a recall improvement. Do not compare metrics using different denominators.

## Regression protocol

For a controlled comparison, fix video, time interval, modality, item cap (test only), language and independent reference. Start separate clean sessions if possible; note previous context, submitted prompt integrity, dates and tool access. Compare both original and changed prompts, and distinguish raw answers from the post-verification timeline. For action claims use actual temporal evidence rather than stills. Annotate whole-answer rows and atomic facts separately. Check multiple videos and repeat trials before claiming a general improvement.

An optional structural regression suite uses synthetic inputs (no copyrighted source reproduction): `node scripts/audit.test.mjs`. It checks that plausible-but-unverified visual claims, wrong-modality evidence, source mismatch, out-of-range timestamps, unsupported speaker attribution, invalid caption use, confirmed-map leakage, missing cells and valid evidence are classified consistently. It does not measure the accuracy of any external model. See repository `CHANGELOG.md` for changes and limitations.
