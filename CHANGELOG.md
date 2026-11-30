# Changelog

## 0.2.0

- Retain overlapping 10-minute context windows; add disjoint 60-second coverage cells and targeted 30/15/5-second visual follow-ups.
- Verify actual prompt submission, response pairing, timestamp targets and source playback clock.
- Separate Ask candidates from independently verified facts; use claim-specific evidence requirements, split partially correct items, and keep uncertainty/rejections in a separate ledger.
- Inspect source intervals independently to discover facts absent from Ask, and disclose sampled vs continuous access.
- Add structural evidence/admission audit and synthetic regression fixtures. No mandatory runtime dependency.

Observed in a small browser experiment: short visual queries returned incorrect or unsupported attributes even with stricter prompts. A 10-minute visual-only question failed while a contextual question returned candidates. Revised prompting alone did not demonstrate a precision improvement. This release improves the verification process; actual end-to-end recall and generalization remain unmeasured. Default time parameters are provisional, not empirical optima.

## 0.1.0

Initial portable Agent Skill for overlapping timeline reconstruction and Markdown document generation.
