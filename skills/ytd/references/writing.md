# Narrative input and evidence assembly

Write the readable chronological record from canonical source records, then let the renderer append saved evidence. The narrative is authored in `narrative.json`; the final `document.md` and paragraph mappings are generated. Read [the archive format](document-format.md), [template](../assets/document-template.md) and executable [input example](run-workflow.md#write-narrative-input).

The [normative narrative-style contract and examples](narrative-style.md) apply to every scene and paragraph. Write what happened, not how the agent obtained it. Use source-language quotations only when their literal form matters; put complete original material in evidence. Preserve meaningful uncertainty without repeatedly narrating the collection procedure.

## Scene and paragraph structure

Use `schema_version: "0.5.0"` and a `scenes` array. Each scene has a unique stable ASCII `id`, a source-supported `title`, and `paragraphs`; each paragraph has a unique stable `id`, exact `text` and canonical `timeline_ids`. Store scenes and paragraphs in source order. Keep IDs stable while revising text so changes can be traced; do not reuse IDs for different subjects.

Group by actual scene, interaction or topic changes, not collection windows. Write connected prose in the requested language, with neutral declarative Korean (`~한다`, `~했다`) when applicable. Include no body H1, summary/conclusion, artificial paragraph count, time-window headings, event tables or transcript lists. The renderer supplies structural headings; paragraph text must not inject headings, hidden markers or extra sections.

Preserve all supported information, including qualifications, negation, examples, numbers, units, technical notation and genuine repetitions. Introduce participants only as established by the source, interleave simultaneous actions/speech where supported and retain uncertainty. No invented transitions, motives, emotions, identities, relationships or causal links. Check scene titles as factual claims too.

Use natural source-supported dialogue in the requested language or faithful indirect speech with clear attribution. Do not routinely repeat a foreign-language quote followed by its translation. Use literal source-language wording only when the wording matters. Automatic captions can establish track wording without establishing the exact audible words or named speaker. Do not turn an Ask paraphrase into a verbatim quote. Quote literal code or technical content in an appropriate fence when required; do not use raw extraction logs as narrative. Restrained bold/inline code may clarify meaningful terms and values.

## Admission and gaps

| Canonical record | Narrative treatment |
| --- | --- |
| Independently verified claim | Preserve every supported detail with its attribution and limits. |
| Caption-supported dialogue | Preserve wording/meaning or faithful translation; preserve the caption-only limitation and uncertain attribution at the relevant scope; do not repeat boilerplate in every sentence. |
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

Save long narrative sections incrementally in `narrative.json`; never shorten remaining material to fit context or response limits. Preserve all candidate inputs and sources across checkpoints. Keep evidence in files rather than asking a model to reconstruct it from memory.

Before finalization, complete [independent semantic review](semantic-review.md) for each merge input, eligible canonical record/gap and whole paragraph. Check details, qualifiers, attribution and source order, including unsupported additions in titles or connective phrases. Separately require the paragraph checks for readable event-focused narrative, natural requested language, neutral titles and natural paragraphs, and correct elapsed time. A complete ID mapping alone is insufficient. Text/source/order changes invalidate affected decisions.

Run the mandatory commands in [validation](validation.md). Only the integrated gate can finalize the document and validation reports. A source-partial or blocked result still needs valid format and applicable review; a failed gate leaves an unfinished draft. If export/publication is requested, preserve the relative evidence links and follow [publication](publication.md) and verify every actual delivered block.
