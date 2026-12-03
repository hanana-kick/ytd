# Narrative input and evidence assembly

Write the readable chronological record from canonical source records, then let the renderer append saved evidence. The narrative is authored in `narrative.json`; the final `document.md` and paragraph mappings are generated. Read [the archive format](document-format.md), [template](../assets/document-template.md) and executable [input example](run-workflow.md#write-narrative-input).

## No narrative length target (mandatory)

Write the full chronological account, not a summary of it. **Do not choose a target or maximum number of characters, words, tokens, pages, scenes, paragraphs or paragraphs per source interval** unless the user explicitly changes the task to a limited excerpt or summary. A model's normal preference for short replies, an example paragraph in the template, a host's per-message output budget, or the number of input batches must never become a final document-length budget. Do not enforce a minimum character count or inflate prose with redundant explanation. Source information, not a ratio or fixed count, determines the length.

This applies equally to a short 20-minute video, a one-hour video and a five-hour recording. A dense short video can need more prose than a quiet long video. If unrelated sources produce nearly identical short outputs despite materially different amounts of recoverable information, investigate omitted information and expand the affected scenes; length alone is not a pass/fail criterion.

Do not omit material because it seems secondary, repetitive, obvious, off-topic, inconvenient to translate, or close to the end. Remove only the same duplicated occurrence introduced by overlapping collection; genuine repetitions, digressions, side conversations, questions/answers, concrete examples, quantities, qualifications and all supported events remain. Do not replace exact supported content with umbrella phrases such as “they continued talking,” “the same process was repeated,” or “various examples were given” when the details were collected. Read originals where necessary instead of relying on compressed notes.

## Scene and paragraph structure

Use `schema_version: "0.5.0"` and a `scenes` array. Each scene has a unique stable ASCII `id`, a source-supported `title`, and `paragraphs`; each paragraph has a unique stable `id`, exact `text` and canonical `timeline_ids`. Store scenes and paragraphs in source order. Keep IDs stable while revising text so changes can be traced; do not reuse IDs for different subjects.

Group by actual scene, interaction or topic changes, not collection windows. Write connected prose in the requested language, with neutral declarative Korean (`~한다`, `~했다`) when applicable. Include no body H1, summary/conclusion, artificial paragraph count, time-window headings, event tables or transcript lists. The renderer supplies structural headings; paragraph text must not inject headings, hidden markers or extra sections.

Preserve all supported information, including qualifications, negation, examples, numbers, units, technical notation and genuine repetitions. Introduce participants only as established by the source, interleave simultaneous actions/speech where supported and retain uncertainty. No invented transitions, motives, emotions, identities, relationships or causal links. Check scene titles as factual claims too.

Use source-supported quotations or faithful translations with clear attribution. Automatic captions can establish track wording without establishing the exact audible words or named speaker. Do not turn an Ask paraphrase into a verbatim quote. Quote literal code or technical content in an appropriate fence when required; do not use raw extraction logs as narrative. Restrained bold/inline code may clarify meaningful terms and values.

## Admission and gaps

| Canonical record | Narrative treatment |
| --- | --- |
| Independently verified claim | Preserve every supported detail with its attribution and limits. |
| Caption-supported dialogue | Preserve wording/meaning or faithful translation; identify caption-only wording and uncertain attribution. |
| Ask-only claim or inference | Keep in the uncertainty evidence/ledger, not as observed factual prose. |
| Conflict | Preserve the competing evidence; create a supported local uncertainty/gap notice where material rather than asserting either candidate. |
| Unavailable category/range | Link a gap record and state the missing range/category at the relevant narrative location. |
| Contradicted claim | Retain as a rejected evidence record; do not present it as an alternative fact. |
| Superseded error | Render the supported correction and keep original/correction links in the merge trail. |

A reported past event belongs to the time of its statement, not an invented on-screen occurrence. Do not infer action or sound from a still image. Do not omit a repeated event because similar wording appeared earlier. Keep the original full-conversion scope when modalities are unavailable.

Map every supported record and every gap to actual narrative paragraphs. Multiple records can share a paragraph and a record can appear in several relevant paragraphs, but links must reflect the actual text. Unmapped supported records fail assembly. Linking unsupported records as rendered facts also fails. For a blocked run with no recoverable information, use an empty scene array and retain the actual blocker; the renderer creates `기록 불가` without inventing content.

## Renderer-owned output

The renderer surrounds exact paragraph text with paired markers:

```markdown
<!-- ytd:paragraph p-00001 -->
Exact paragraph text from narrative.json.
<!-- /ytd:paragraph p-00001 -->
```

It derives `document-map.jsonl` with `timeline_id`, `caption_ids`, `paragraph_ids`, `section_anchors`, `disposition` and mapped paragraph hashes. Dispositions are `rendered`, `gap` or `uncertainty`. The map refers to actual narrative paragraphs or explicit uncertainty entries; a filename/link/appendix-only occurrence is not narrative preservation. Keep supersession history in `merge-map.jsonl`.

The appendix uses exactly [the four required sections](document-format.md). It reads original description/captions, full Ask prompt/reply text and textual observation logs from saved files, and links preserved media. Unsupported and rejected candidates remain visible in the evidence ledger. Unknown/absent sources use explicit reasons, not placeholder artifacts. Caption bins are disjoint ten-minute presentation bins independent of collection windows, with original IDs/text and exact counts.

Do not edit `document.md` or generated mappings to hide a discrepancy. Edit the narrative/canonical accounting, preserve raw originals, repeat the affected review and reassemble. `render-document.mjs` is available for a provisional partial preview; it does not authorize delivery or independently verify claims.

## Incremental work and final review

**Use a bounded input working set and unbounded cumulative output.** Follow the commands in [run workflow](run-workflow.md#write-narrative-input). The 32-record default for `writing.mjs next` is only a tunable input work-set size; it is not a maximum amount of prose, maximum number of batches, or a claim that 32 records always fit. Reduce it as information density, source evidence, translation and actual model/tool output limits require. It can also be increased when appropriate. Never calculate a total output token budget and divide it across the video.

1. Finish lossless canonical accounting, then use `writing.mjs status RUN` and `writing.mjs next RUN [BATCH_RECORDS]` to obtain the earliest unlinked eligible records/gaps in canonical order. Read the full records and applicable raw evidence for this work set only. Keep only necessary neighboring context for continuity; a continuity note is not evidence and must not replace any original record.
2. Write every detail from the current work set into natural prose, creating as many paragraphs or scenes as the actual material requires. Continue an existing scene across batch boundaries when it is still the same event/topic. Do not use batch or chunk boundaries as narrative headings. If output space is insufficient, reduce the work set further; do not compress. If a single record is too large for one operation, split its content into traceable atomic canonical records with complete input mappings, or write the entire record across successive locally saved paragraphs before treating it as finished. Preserve the original text, all details and IDs/provenance. Do not mark a partially written record as finished.
3. Save only complete new scene/paragraph objects in a small batch JSON file in temporary storage. Append with `writing.mjs append RUN BATCH.json`. This atomically updates `narrative.json` under the run lock while retaining previous paragraph text and IDs, avoiding a model-generated rewrite of the entire accumulated file. An existing last scene may be continued with its unchanged title/ID; for corrections or insertion into an earlier scene, edit that exact earlier material, keep stable IDs and repeat affected review. If interrupted mid-record, retain the partial local work and its unresolved unit/ID in a checkpoint and finish it before advancing. Do not append malformed or truncated JSON.
4. Re-read progress from disk; repeat until there are no pending eligible records or gaps and no incomplete local work. On resumption, re-read the original run and saved narrative, not just the last generated answer. If previous paragraphs already link many IDs to a summary, `next` alone cannot detect this; expand their actual content against the original material and review it. Use `writing.mjs check RUN` as a required pre-review check; it checks structural mapping only.
5. Keep collected evidence, timeline, checkpoints and narrative on disk. The renderer assembles the complete file from all saved paragraphs and evidence without imposing a total length cap. Chat output is for delivery/status, not the full record. If an overall runtime/resource constraint prevents finishing, preserve the absolute run path, the last finished work and remaining IDs/ranges. Report unfinished draft; do not silently switch to summarization.

Do not mistake a fixed-size working set or a small final chat message for the final document. No character count is a completion target.

Before finalization, complete [independent semantic review](semantic-review.md) for each merge input, eligible canonical record/gap and whole paragraph, processing review tasks in manageable batches if the full queue exceeds context. Check each information unit, qualifier, attribution and source order, including unsupported additions in titles or connective phrases. If a paragraph summarizes several records and drops even one supported detail, fail the corresponding comparison and expand the affected prose. A complete ID mapping or arbitrary word/character count is insufficient. Text/source/order changes invalidate affected decisions.

Run the mandatory commands in [validation](validation.md). Only the integrated gate can finalize the document and validation reports. A source-partial or blocked result still needs valid format and applicable review; a failed gate leaves an unfinished draft. If export/publication is requested, preserve the relative evidence links and verify the delivered layout.
