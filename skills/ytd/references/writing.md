# Document writing

Write for a reader who needs the video's information without watching it. Preserve chronology, evidence, all confirmed claims, details and distinct repetitions, not the original medium's formatting. No highlight selection or importance filtering. Use the user's requested language; preserve original spelling of names/notation where relevant.

Use sections based on real topic or scene boundaries. Include time ranges. For each section, weave the dialogue and simultaneous visual/audio events into readable prose. Keep exact authorized speech as quotation only when verified. Otherwise identify it as a paraphrase or uncertain transcription. Do not rewrite attributed speculation as fact. Preserve qualifications, units, uncertainty, negation, distinctions, numbers, comparisons and arguments. Use tables for actual tabular information and code blocks for actual code, not as a way to abridge it. Describe meaningful layouts and diagrams verbally without claiming to reproduce their full visual appearance.

Every supported timeline record and caption must map to one or more document sections. Use stable section anchors and `document-map.jsonl` entries containing `timeline_id`, `caption_ids` (if present), and section anchors. Where a record is unresolved or a range unavailable, mark the limitation in the relevant section and validation report. Never insert fabricated connecting events, psychological motives, timestamps or causal relationships.

For large inputs, write chronological sections to disk one at a time. Use the merged timeline as the source of truth, not prior generated prose. Retain adjoining context to ensure smooth boundaries without repeating merged overlap records. Do not delete genuine repetitions or details merely to fit a context or output limit.

Use `assets/document-template.md` as a scaffold. The prose document is not a list of Ask questions, a transcript dump, a summary, or an unverified reconstruction. Keep source provenance accessible via stable IDs and the accompanying evidence/validation files.

## Evidence admission gate

Only records with status directly_verified or caption_supported may appear as confirmed information in the main document. Caption-supported reported events remain explicitly attributed to the speaker/caption, and automatic captions are identified as such. Do not turn Ask reports, inferred roles, guessed movement, unsupported numbers or unresolved conflicts into fluent factual prose. Write the verified portions of mixed claims and preserve the other atoms with reasons in `unverified.md`. Indicate affected ranges/modalities in the main text instead of inventing continuity. A partial document still contains every supported record, in original chronological order.

In `document-map.jsonl`, each timeline ID has one mapping with `section_anchors` (array of stable strings), `caption_ids` and `presentation` (confirmed/uncertainty/excluded). Confirmed records must map to at least one actual document section; other records can map to uncertainty notes or be excluded from the main narrative and retained in the audit ledger. No unverified record may be mapped as confirmed. Check that all supported details are actually present; a mapping alone does not prove that.
