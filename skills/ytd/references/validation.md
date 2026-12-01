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

## Document checks — mandatory archive format and fidelity

Read [document format](document-format.md). The same `document.md` MUST start with the two prescribed quotes and contain exactly `## 글 기록` then `## 증적` with the fixed four evidence H3 sections. Captions MUST be the last section, using disjoint 10-minute bins and exact collected text/IDs/counts.

### Format gate (required, separate from source completion)

Run `node scripts/check-document.mjs /absolute/run` from the skill directory when Node.js is available. It reads the actual Markdown, metadata, captions and evidence registry. Check for `format_ok: true`; exit 1 is a format error and exit 2 an input error. Correct all errors and rerun. Without Node.js, manually apply every format rule against the saved files. Record `document_format: passed` or `failed` in `validation.md`. A failed format is an unfinished draft even if source collection was complete. Partial/blocked source coverage does not excuse formatting deviations.

The checker enforces opening blockquotes, heading hierarchy/order, non-log narrative layout, fixed evidence labels, caption totals, disjoint bins, per-bin counts, stable caption IDs, exact caption strings/order, original description when present in metadata, and submitted Ask prompt/interaction accounting. It cannot determine whether paragraphs are natural or semantically accurate, verify all raw Ask reply contents or direct observation artifacts, or establish source completeness. Explicitly review those against the saved evidence. If writing to a user-requested Notion page, verify the native block structure after publishing.

### Narrative fidelity

Compare each supported information unit to actual prose: meaning, wording/translation, attribution, qualifications, units, sequence and simultaneity. Check natural scene headings and connected paragraphs, not a raw log or summary. Require every supported caption/record to be faithfully represented above the evidence heading; an appendix-only occurrence or a section link is not a match. Distinguish uncertainty, preserve genuine repetitions and identify gaps where they occur. Keep the original full-conversion scope; do not silently redefine success to captions or samples.

### Evidence preservation

Compare actual source metadata, original descriptions, caption strings, actual submitted prompts/replies, direct observation logs and captured media against saved raw files. Verify original language, exact wording, original timing and IDs, distinct repeats, raw invalid/truncated replies, quota/access skips, and actual working artifact links. Preserve normalized timeline and audit accounting in sidecars, not an extra evidence H3. Do not overwrite raw data to match the prose. Report narrative information preservation and evidence preservation separately in `validation.md`; record missing/redacted materials. Never count an appendix-only fact as rendered narrative.

The optional `scripts/audit.mjs <run-directory>` checks the structural evidence, source IDs, timelines, mappings and disjoint coverage ledger. The smaller `scripts/check-timeline.mjs` checks the two JSONL files. They are not the document-format gate, do not inspect media or prose, and cannot certify factual accuracy or source recall. Use the format gate in addition to the source audit, then perform the semantic and raw evidence comparisons. Without Node.js, perform the same checks manually.

## Status and report

Write `validation.md` with video identity, settings, caption track/language, observed capabilities, query outcomes, coverage measures above, supported-record preservation, outstanding records, conflicts and gaps. Include a range/category/reason table, `document_format: passed` or `failed`, separate narrative/evidence preservation results, and `source_recall: unknown` unless an independent reference exists. Do not change source coverage status merely because format passes.

- `verified-within-scope`: all requested modalities/ranges have actually been reviewed at an explicitly stated granularity, all supported evidence is faithfully rendered, no known unresolved conflicts or coverage gaps remain, and the report states what was independently checked. This is not a claim of perfect sensory equivalence or a measured 100% source recall.
- `partial`: any requested range or modality remains unavailable, sparsely sampled, unresolved or unrendered. This includes caption-only runs for a full-video request. Report separately if collected-information preservation reached 100%.
- `blocked`: access, source rights or capabilities prevent meaningful collection. Preserve any completed work and give the concrete blocker.

## Research and repeatability

Define reference information units before evaluating precision or recall. Record the video, range, category, exact submitted prompt, session, response, comparison evidence and adjudication. Mark invalid inputs and exclude them from quality scores. Separate response receipt, syntactic time-range compliance, successful seek, claim accuracy and recall; they have different denominators.

Use independently annotated source material for accuracy/recall. Compare fresh sessions for reproducibility and record whether history was reset; they are not independent ground truth. Fixed-count probes can measure particular checks but cannot evaluate exhaustive extraction. Do not claim that a 10-minute refusal proves shorter windows are optimal, or generalize one video's result to all videos.
