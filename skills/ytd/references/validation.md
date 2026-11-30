# Validation and completion

Validate collection, evidence, merging and prose separately. Report numerators, denominators, units and scope. Use `unknown` when a denominator is unavailable; a zero-item set does not justify 100% recall.

## Collection and observation coverage

| Measure | Definition | What it establishes |
| --- | --- | --- |
| Planned range coverage | Union of planned intervals / video duration | Work was scheduled |
| Query range coverage | Union of submitted request intervals / duration | Requests were sent, including unsuccessful ones |
| Original-source review coverage | Union of intervals actually inspected, separately for video and audio / duration | The stated source modality was reviewed over those ranges |
| Frame sampling | Count and actual timestamps of inspected frames | Point observations only; no continuous interval coverage |
| Caption track coverage | Available source segments and gaps for the selected track | Track availability, not all audible speech |
| Collected-information preservation | Faithfully rendered supported records / all supported records | Known evidence survived document writing |
| Source recall | Correctly recovered reference units / independently annotated source units | Extraction completeness against that reference only |

Clip intervals to the video bounds and use their union; never sum overlaps. Keep point samples separate from interval measures. Do not fill the intervals between screenshots or inherit a parent query's scope as observed coverage. An accessible player, a valid timestamp link and a model's claim of visual access are not observed coverage.

If corrupt input no longer contains a verifiable requested range, report actual submitted-range coverage as unknown for that attempt. Keep its intended range separate and count the submission in the attempt budget. Do not silently substitute the planned range for the actual sent question.

Check every requested category in every planned leaf window and all seven categories in every disjoint coverage cell. In `plan.json`, separate `query_status` from `observation_status`; in `coverage.jsonl`, check collection `status`, observation `mode` and the separately recorded `query_status`. Record evidence IDs and keep known gaps even when another category succeeded. A completed refusal has no extracted observations. A truncated answer is partial until its missing range is collected. An answer to an input-corrupted prompt is an invalid trial.

## Evidence and chronology

- Check unique IDs, resolved references, record types, time bounds, source kinds and schema versions. Keep Ask origin independent of verification status. Verification IDs must point to original evidence applicable to the claim and its time span.
- Check static appearance against frames and actions against observed intervals. Verify text/numbers individually, including OCR uncertainty. Audio claims require actual audio inspection. An audio-unavailable range is not silence.
- Keep automatic-caption accuracy and speaker identity uncertain unless independently checked. A caption-supported quote means the caption track contains it; it does not certify every audible word.
- Track every pre-merge record and canonical record through a merge/document disposition. Preserve genuine repetitions. Distinguish discussion of past events from events directly shown.
- For contradicted claims, retain the refuting original evidence and reject the assertion from narrative. For conflicts, retain both claims and the resolving evidence or an unresolved flag. Same-model self-correction, another model's agreement, and a fresh Ask session alone cannot resolve a source conflict.

## Document checks

Compare each supported information unit to the actual prose: meaning, wording/translation, attribution, qualifications, units, sequence and simultaneity. A section link alone is not a match. Require all supported records and captions to be represented faithfully. Route Ask-only, inferred and conflicting items to explicit uncertainty locations; never count these as confirmed narrative facts.

Check that every gap is visible in the relevant section and the report. Repair missing collected information without inventing uncollected information. Keep the user's original full-conversion scope; do not silently redefine success to captions or sampled frames.

The optional `scripts/audit.mjs <run-directory>` combines record checks with video identity/duration, document mappings, caption preservation and the disjoint coverage ledger. It uses the new `evidence.jsonl` registry. The smaller `scripts/check-timeline.mjs` helper checks the declared record structure and source-reference rules only. It does not open media, assess prose or certify semantic truth. A zero exit code may describe a valid but partial run. Without Node.js, perform the same checks manually.

## Status and report

Write `validation.md` with video identity, settings, caption track/language, observed capabilities, query outcomes, coverage measures above, supported-record preservation, outstanding records, conflicts and gaps. Include a range/category/reason table and `source_recall: unknown` unless an independent reference exists.

- `verified-within-scope`: all requested modalities/ranges have actually been reviewed at an explicitly stated granularity, all supported evidence is faithfully rendered, no known unresolved conflicts or coverage gaps remain, and the report states what was independently checked. This is not a claim of perfect sensory equivalence or a measured 100% source recall.
- `partial`: any requested range or modality remains unavailable, sparsely sampled, unresolved or unrendered. This includes caption-only runs for a full-video request. Report separately if collected-information preservation reached 100%.
- `blocked`: access, source rights or capabilities prevent meaningful collection. Preserve any completed work and give the concrete blocker.

## Research and repeatability

Define reference information units before evaluating precision or recall. Record the video, range, category, exact submitted prompt, session, response, comparison evidence and adjudication. Mark invalid inputs and exclude them from quality scores. Separate response receipt, syntactic time-range compliance, successful seek, claim accuracy and recall; they have different denominators.

Use independently annotated source material for accuracy/recall. Compare fresh sessions for reproducibility and record whether history was reset; they are not independent ground truth. Fixed-count probes can measure particular checks but cannot evaluate exhaustive extraction. Do not claim that a 10-minute refusal proves shorter windows are optimal, or generalize one video's result to all videos.
