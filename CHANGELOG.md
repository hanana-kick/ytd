# Changelog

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
