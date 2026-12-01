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

## Primary Ask pass accounting

Review every primary window in `plan.json`: when Ask was available, one combined query should have been submitted and its actual prompt/reply or failure preserved. Confirm that replies were compared with provisional records. Flag missing submissions without a concrete blocker as workflow omissions; do not automatically re-query after a quota stop.

Report planned primary chunks, chunks with at least one submitted Ask request, chunks with valid replies, failed/corrupted submissions, and chunks skipped due to quota or other access limitations, with reasons and time ranges. Preserve the first limit error and check that no further Ask requests were attempted within the run. A skipped request is not a completed cross-check or an original-source observation.

If quota prevents Ask but original sources suffice, continue and judge coverage by the evidence obtained. Missing source modalities still require a `partial` result. Quota exhaustion alone does not force a blocked result or imply missing source facts.

## Evidence and chronology

- Check unique IDs, resolved references, record types, time bounds, source kinds and schema versions. Keep Ask origin independent of verification status. Verification IDs must point to original evidence applicable to the claim and its time span.
- Check static appearance against frames and actions against observed intervals. Verify text/numbers individually, including OCR uncertainty. Audio claims require actual audio inspection. An audio-unavailable range is not silence.
- Keep automatic-caption accuracy and speaker identity uncertain unless independently checked. A caption-supported quote means the caption track contains it; it does not certify every audible word.
- Track every pre-merge record and canonical record through a merge/document disposition. Preserve genuine repetitions. Distinguish discussion of past events from events directly shown.
- For contradicted claims, retain the refuting original evidence and reject the assertion from narrative. For conflicts, retain both claims and the resolving evidence or an unresolved flag. Same-model self-correction, another model's agreement, and a fresh Ask session alone cannot resolve a source conflict.

## Document checks

The final `document.md` must contain both the written record and its evidence appendix in that order. Check the two parts independently.

### Narrative

Compare each supported information unit to the actual prose: meaning, wording/translation, attribution, qualifications, units, sequence and simultaneity. A section link alone is not a match. Require all supported records and captions to be represented faithfully. Route Ask-only, inferred and conflicting items to explicit uncertainty locations; never count these as confirmed narrative facts.

Check that the record reads as connected prose rather than a chronological list of raw records, with headings at actual scene/topic boundaries. Verify that transitions, causal relationships, attribution and dialogue are supported. For every `rendered` mapping, check that the information appears in the narrative above the appendix, not only in the evidence or a link. Check that every gap is visible in the relevant section and the report. Repair missing collected information without inventing uncollected information. Keep the user's original full-conversion scope; do not silently redefine success to captions or sampled frames.

### Evidence appendix

- Check that the appendix follows the entire narrative in the same `document.md`, and includes actual collected text rather than filenames or summaries. Do not count a sidecar-only deliverable as the required document format.
- Reconcile original metadata/caption strings, actual prompts and replies, direct observation logs, timeline IDs and validation records against the saved files. Preserve exact original-language text, original timestamps, invalid/truncated replies and explicit quota/access skips. No rewriting raw data to match the narrative.
- Verify that every collected textual artifact within the authorized scope is represented, all canonical records are present and correctly labeled as processed data, all distinct repetitions are retained, and actual saved media links resolve. Record missing artifacts and necessary redactions explicitly.
- Report narrative information preservation and evidence-appendix preservation separately in `validation.md`; an appendix-only occurrence cannot count toward narrative preservation. Mark missing collected evidence or missing required narrative/appendix sections as incomplete until repaired. A partial or blocked run must still distinguish what was obtained from what was unavailable.


The optional `scripts/audit.mjs <run-directory>` combines record checks with video identity/duration, document mappings, caption preservation and the disjoint coverage ledger. It uses the new `evidence.jsonl` registry. The smaller `scripts/check-timeline.mjs` helper checks the declared record structure and source-reference rules only. It does not open media, assess prose, verify the document's two-part format, compare the actual embedded raw evidence against the sidecars, or certify semantic truth. The agent must perform these document checks explicitly. A zero exit code may describe a valid but partial run. Without Node.js, perform the same checks manually.

## Status and report

Write `validation.md` with video identity, settings, caption track/language, observed capabilities, query outcomes, coverage measures above, supported-record preservation, outstanding records, conflicts and gaps. Include a range/category/reason table and `source_recall: unknown` unless an independent reference exists.

- `verified-within-scope`: all requested modalities/ranges have actually been reviewed at an explicitly stated granularity, all supported evidence is faithfully rendered, no known unresolved conflicts or coverage gaps remain, and the report states what was independently checked. This is not a claim of perfect sensory equivalence or a measured 100% source recall.
- `partial`: any requested range or modality remains unavailable, sparsely sampled, unresolved or unrendered. This includes caption-only runs for a full-video request. Report separately if collected-information preservation reached 100%.
- `blocked`: access, source rights or capabilities prevent meaningful collection. Preserve any completed work and give the concrete blocker.

## Research and repeatability

Define reference information units before evaluating precision or recall. Record the video, range, category, exact submitted prompt, session, response, comparison evidence and adjudication. Mark invalid inputs and exclude them from quality scores. Separate response receipt, syntactic time-range compliance, successful seek, claim accuracy and recall; they have different denominators.

Use independently annotated source material for accuracy/recall. Compare fresh sessions for reproducibility and record whether history was reset; they are not independent ground truth. Fixed-count probes can measure particular checks but cannot evaluate exhaustive extraction. Do not claim that a 10-minute refusal proves shorter windows are optimal, or generalize one video's result to all videos.
