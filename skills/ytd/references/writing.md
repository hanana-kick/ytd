# Document writing

Write for a reader who needs the video's information without watching it. Preserve chronology, evidence, all confirmed claims, details and distinct repetitions, not the original medium's formatting. No highlight selection or importance filtering. Use the user's requested language; preserve original spelling of names/notation where relevant.

Use sections based on real topic or scene boundaries. Include time ranges. For each section, weave the dialogue and simultaneous visual/audio events into readable prose. Keep exact authorized speech as quotation only when verified. Otherwise identify it as a paraphrase or uncertain transcription. Do not rewrite attributed speculation as fact. Preserve qualifications, units, uncertainty, negation, distinctions, numbers, comparisons and arguments. Use tables for actual tabular information and code blocks for actual code, not as a way to abridge it. Describe meaningful layouts and diagrams verbally without claiming to reproduce their full visual appearance.

Every supported timeline record and caption must map to one or more document sections. Use stable section anchors and `document-map.jsonl` entries containing `timeline_id`, `caption_ids` (if present), and section anchors. Where a record is unresolved or a range unavailable, mark the limitation in the relevant section and validation report. Never insert fabricated connecting events, psychological motives, timestamps or causal relationships.

For large inputs, write chronological sections to disk one at a time. Use the merged timeline as the source of truth, not prior generated prose. Retain adjoining context to ensure smooth boundaries without repeating merged overlap records. Do not delete genuine repetitions or details merely to fit a context or output limit.

Use `assets/document-template.md` as a scaffold. The prose document is not a list of Ask questions, a transcript dump, a summary, or an unverified reconstruction. Keep source provenance accessible via stable IDs and the accompanying evidence/validation files.
