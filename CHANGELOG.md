# Changelog

## 0.5.1

- Prohibit self-imposed narrative length caps and quotas throughout extraction, merging, writing, review and delivery. Real per-request model/tool budgets require smaller work sets, not shorter records. Completion is evidence-driven, never character-count-driven.
- Add `writing.mjs status/next/append/check` for incremental, resumable narrative writing from the canonical timeline. Select pending eligible records/gaps, append new paragraphs atomically without regenerating previous prose, and diagnose missing mappings. The default 32-record work set is tunable and does not limit total output or batch count.
- Keep all original information, repetitions and detailed independent semantic checks. Review large queues in batches; a short overview linked to all IDs is not preservation. Separate unfinished writing/review from valid source-partial completion.
- Report actual narrative characters, paragraphs, required/linked/pending records in integrated validation as diagnostics, not length thresholds.
- Add synthetic tests for draining 20-, 60- and 300-minute work sets, preserving previous prose, repeated records and large paragraphs, and rejecting malformed or unsupported mappings. Retain the 0.5.0 run/narrative/review contracts, 0.3.0 source schemas, fixed archive format, temp directories and Ask quota behavior.

## 0.5.0

1. Add deterministic document assembly from saved narrative and original evidence, including exact caption bins/counts, complete Ask interactions, observation logs with retained media links, safe artifact paths and generated paragraph mappings.
2. Add a dependency-free Node.js run manager with unique OS temporary directories, immutable caption imports, durable Ask reservations/results, bounded extra requests, persisted quota/access stops and identity-checked resumption.
3. Make whole-run finalization mandatory. Validate actual artifacts, collection/Ask accounting, every merge input, the rendered document and mappings before replacing deliverables; retain failed results as unfinished drafts.
4. Align evidence/schema/runtime contracts for complete empty caption tracks, unknown cue ends, invalid Ask input with unknown actual scope, missing error/access replies and preserved requested scope. Keep timeline/evidence schema version 0.3.0; new run contracts use 0.5.0.
5. Add independent semantic review tasks for every merge input, eligible record/gap and whole paragraph. Bind explicit reviewer decisions to current source bytes, text, mappings and order; missing, stale, failed or unavailable reviews block delivery. Review declarations do not automatically establish source truth or recall.
6. Add a reproducible real-source sampled-frame benchmark: six Big Buck Bunny frames, 19 partial reference units and 98 independently extracted candidates. Retain separate AI adjudication with 97 supported, zero unsupported, one unassessed and seven compound claims; precision remains unknown where unassessed judgments prevent scoring. Full-video/audio/Ask quality and improvement over earlier versions remain unmeasured.
7. Replace duplicated workflow instructions with focused executable run/review references, current CLI examples and mandatory Node.js 18+ finalization guidance. Preserve the Korean archive format and distinguish diagnostics, semantic judgments, source coverage and completion.

## 0.4.1

- Require a unique operating-system temporary run directory for new work (use /tmp on macOS/Linux when writable, the system temp directory on Windows).
- Stop creating ytd-output directories in projects or repositories; keep intermediate artifacts in temporary staging and export the final document/evidence only to an explicitly requested destination when applicable.
- Preserve absolute run paths for resumption and keep artifacts until delivery/verification; temporary storage is not guaranteed to persist. Existing document format, Ask policy and schemas are unchanged.

## 0.4.0

- Enforce a fixed archive page-body format derived from a reference layout without publishing private source content: two opening quotes, Korean H2 narrative/evidence, scene-based H3 prose, and four ordered evidence H3 sections.
- Require original captions last, in disjoint ten-minute H4 bins, with stable IDs, original timestamps/text and exact per-bin/total counts. Preserve actual submitted Ask prompts and captured replies under the existing Ask status section.
- Add a required document-format gate (manual equivalent if Node.js is unavailable), independent of source completeness. Check actual Markdown, metadata, caption strings, bin structure and Ask interaction/prompt accounting; fail incomplete or malformed output.
- Keep normalized timeline and accounting in existing JSONL sidecars rather than adding extra evidence headings. Retain existing 0.3.0 schemas and v0.3.1 Ask/quota rules.
- Add 24 synthetic regression cases for the format checker. Semantic fidelity and source recall remain separate checks.

## 0.3.2

- Define recording as organized source data transformed into coherent, human-readable chronological prose, rather than a timeline list or transcript dump.
- Require one final Markdown document with the complete written record above an evidence appendix containing the actual original text, Ask interactions, observation logs, media references, normalized timeline and validation records.
- Preserve source-language text and immutable sidecars; clearly distinguish raw source evidence, AI replies and processed records. Keep unsupported claims out of confirmed prose.
- Audit narrative preservation and appendix preservation separately; appendix-only records do not satisfy narrative coverage.
- Retain v0.3.1 Ask usage/quota behavior and v0.3.0 data schemas.

## 0.3.1

- Require one combined YouTube Ask cross-check per primary chunk by default, even with captions and direct evidence.
- Compare replies with provisional records, discover missing information, and keep independent source verification and bounded targeted follow-ups.
- On explicit usage/rate/quota limits, stop subsequent Ask calls for the current run, preserve skipped ranges, and continue all other collection and writing without waiting.
- Account for submissions, valid replies and skips; accept the additive `skipped_quota` coverage query state while preserving the 0.3.0 timeline/evidence format.

## 0.3.0

- Integrate the published v0.2 independent-verification workflow and preserve its disjoint coverage cells, document accounting and legacy audit.
- Separate claim origin, verification state and temporal basis; explicitly version timeline/evidence JSONL and retain contradicted claims.
- Register original source evidence with stable references, checked input provenance and applicable claim/time support. Distinguish captions, audible words and speaker identity.
- Add whole-run structural checks around the evidence validator, plus the original v0.2 script/schema for existing runs. No automatic promotion of old verification flags.
- Verify submitted prompts and response pairing. Bound total submissions, retain invalid-input diagnostics, and stop unavailable Ask routes.
- Use provisional 600/120, 60/12 and 30/6 overlapping collection windows separately from 60-second disjoint audit cells.
- Trace all records to prose or explicit uncertainty/gaps; preserve genuine repeated information.
- Document the exploratory pilot's limitations. Structural tests and a synthetic agent execution do not establish real-video precision or recall improvements.

## 0.2.0

- Retain overlapping 10-minute context windows; add disjoint 60-second coverage cells and targeted 30/15/5-second visual follow-ups.
- Verify actual prompt submission, response pairing, timestamp targets and source playback clock.
- Separate Ask candidates from independently verified facts; use claim-specific evidence requirements, split partially correct items, and keep uncertainty/rejections in a separate ledger.
- Inspect source intervals independently to discover facts absent from Ask, and disclose sampled vs continuous access.
- Add structural evidence/admission audit and synthetic regression fixtures. No mandatory runtime dependency.

Observed in a small browser experiment: short visual queries returned incorrect or unsupported attributes even with stricter prompts. A 10-minute visual-only question failed while a contextual question returned candidates. Revised prompting alone did not demonstrate a precision improvement. This release improves the verification process; actual end-to-end recall and generalization remain unmeasured. Default time parameters are provisional, not empirical optima.

## 0.1.0

Initial portable Agent Skill for overlapping timeline reconstruction and Markdown document generation.
