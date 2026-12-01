# Written record and evidence

Recording is the transformation of raw source data into an organized timeline, then into a human-readable written account. The account comes first; actual collected raw evidence follows. This is not a summary, raw timeline, caption dump or extraction report.

## Required format

Read [the mandatory archive format](document-format.md) and [template](../assets/document-template.md) before writing. The exact opening blockquotes, Korean H2/H3 headings, evidence order, labels, code blocks and caption bins are required. No title/frontmatter or additional H2/H3 evidence sections. The title belongs to the external page metadata. The example is a reusable layout, not source content.

Write the narrative first with actual scene/topic H3 titles (no time/chunk prefixes) and natural paragraphs; then append the four evidence sections. Keep no separate conclusion or summary. Use Korean declarative narrative (`~한다`, `~했다`) when writing Korean, or the explicitly requested language for prose. Keep structural labels in Korean. Do not localize or replace the fixed headings.

## Narrative

Write from the canonical timeline in source order. Preserve all supported information, qualifications, negations, examples, numbers, units, technical notation and genuine repetition. Group events by actual changes in scene, interaction, discussion or situation, not by the boundaries used for collection. Use coherent paragraphs that introduce participants and context as established by source evidence, interleave actions and speech, and continue the sequence naturally.

- Use a natural account appropriate to the source (story-like narrative for scenes and interactions; factual prose for demonstrations/explanations). No fictional additions, invented transitions, imagined motivations or unsupported emotions. Causality and relationship claims need source support.
- Include spoken content within prose using quotation marks for exact source wording or a faithful translated quotation with clear provenance. Use longer source quotations as standalone blockquotes only when needed. Identify uncertain automatic caption wording and unknown speaker attribution. Never turn an Ask paraphrase into a verbatim quote. Preserve original-language names/terms in parentheses when that clarifies the translation or uncertainty.
- Describe actions, setting, visual details, on-screen text and sounds alongside simultaneous dialogue. Preserve technically meaningful details; use inline code for exact values, labels or notation, and quote actual source code as a code block where necessary. Do not use a bullet list/table of scenes, raw caption rows or generated timestamps as the body. Use time references within prose selectively when supported.
- Use restrained bold for important facts or terms rather than emphasizing every sentence. Do not impose an arbitrary number of paragraphs, a fixed paragraph length or an arbitrary number of scenes. Write every recoverable fact, including seemingly minor ones, without abridging the rest of a long source.

### Admission and uncertainty

| Record | Treatment |
| --- | --- |
| Independently verified claim | Render all supported details in the chronological account |
| Caption-supported dialogue | Preserve the original meaning/wording or faithful translation; label caption-only and uncertain transcription where needed |
| Ask-only claim or inference | Keep in the evidence/uncertainty ledger, not as an observed fact |
| Conflict | Mark material uncertainty in the narrative and preserve the discrepancy in evidence |
| Unavailable category/range | Place a local gap notice and record range/category/reason |
| Contradicted claim | Preserve original and refuting evidence as a rejected record, not an alternative fact |
| Superseded error | Render the verified correction and retain the original in audit records |

Do not equate a character, narrator and performer without evidence. A speaker's account of a past event belongs to the time of the statement, not a falsely observed on-screen event. A still image cannot establish action or sound. A caption can establish the track wording without proving exact audible words or identity. Preserve uncertainties and meaningful repetition rather than hiding them for readability.

## Evidence appendix

Follow the exact four H3 sections and subsection order specified in the format contract. The appendix is in the same `document.md` after the last narrative paragraph. Include actual collected textual evidence, not just references. Preserve original wording, language, IDs, times, invalid/truncated responses and observed limitations. Clearly distinguish source metadata and captions, AI-generated replies, agent observation logs and processed verification. Use inert text fences and actual links to preserved media artifacts. Do not invent unavailable content. Include only authorized source evidence and exclude unrelated credentials or private account material, noting necessary redactions.

The caption appendix is last: use disjoint 10-minute groups, stable IDs, original start timestamps, original text, counts and the exact H4/technical row format. The groups do not overlap even if the collection windows do; deduplicate the same original ID, never distinct repeated speech. Keep exact times and original text in `captions.jsonl`; render multiline records losslessly as specified in the format contract. Use actual captured Ask question/reply blocks in the Ask section if submissions occurred. If access/quota prevented them, state the actual reasons and counts rather than inserting fake interactions.

Keep the canonical timeline and raw/processed audit mappings as sidecars. The reference format does not have a separate normalized-timeline heading; do not add one. Preserve raw observation and uncertainty/validation records under the existing observation/verification heading.

## Mapping and incremental writing

Write `document-map.jsonl` with `timeline_id`, `caption_ids`, `section_anchors`, and `disposition` (`rendered`, `uncertainty`, `gap`, `superseded`). Map every canonical record including unresolved and contradicted records. A rendered mapping must identify actual prose under a narrative H3, not an appendix location, filename or link. Use the observation/verification evidence or local gap location for uncertainty/gap mappings; retain the complete `unverified.md` ledger and correction references.

Write long narrative sections incrementally to disk from the timeline. Checkpoint the last completed record; never shorten the remainder to fit a context/output limit. Only after finishing the narrative, append the four evidence sections incrementally from saved raw files. Keep the raw files unchanged. Never finish with an empty/placeholder appendix. In partial or blocked runs, preserve the same structure with actual explicit missing-data reasons.

Before returning the record, run the required format gate and the source/semantic checks in [validation](validation.md). Repair format violations; a passing structure does not establish source completeness or prose fidelity. No separate summary or completion text in the document after the final caption evidence.
