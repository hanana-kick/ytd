# Timeline merge

Preserve raw evidence and per-window inputs. Write a separate canonical timeline and `merge-map.jsonl` so every input record has a disposition and can be traced back to its sources.

Use the executable [input and mapping shapes](run-workflow.md#record-source-observations-and-merge-inputs). Keep original JSONL inputs under `chunks/` with globally unique IDs; every canonical target must be reachable from at least one input mapping. Do not replace those inputs with the merged output.

## Lossless accounting, not compression

Never merge distinct information units into a generic synopsis to fit a model's output limit or to reduce final prose length. Preserve dialogue, specific details, examples, qualifications, amounts and genuine repetitions across all source intervals. If the merger cannot express all details of a dense source set in one operation, split the merge work into chronological sets and save each result with the original inputs and complete mappings. Split oversized compound canonical records into traceable atomic records; retain every information unit and source/caption ID across their targets. A shorter list of canonical IDs alone is not successful merging.

## Identity, time and chronology

1. Normalize time units and entity labels without altering source text. Keep unknown speaker identity unknown. Reuse stable caption segment IDs across windows.
2. Match duplicate occurrences using source anchors, temporal intersection, type, entities and event sequence. Similar text, nearby timestamps or overlapping windows alone do not prove a duplicate. Keep actual repeated speech/actions at different times.
3. Rejoin caption segmentation while retaining every original segment ID and word. Do not clip a sentence at a window boundary. Preserve overlapping speakers and uncertain transcription.
4. Sort known events by absolute video time. Preserve simultaneous observations without fabricating order. Put records with unknown times under their known window with an explicit timing limitation.
5. A narrated past event is a statement at the narration time, not an on-screen event at that time. Keep the speaker's account and any directly depicted event separate.

## Claim-level support

6. Split observations containing independently checkable facts. “A helicopter is visible” and “the helicopter is landing” require different evidence. A frame confirming the first must not upgrade the second.
7. Preserve the union of compatible, independently supported details. Keep their `source_ids`, `caption_ids` and `window_ids`. Do not import extra details from an unverified duplicate merely because part of it matches.
8. Keep how a claim was found in `origin`. An Ask-discovered claim may become `verified` only when `verification_evidence_ids` point to applicable original source observations. Retain the Ask response in provenance; do not rewrite its origin as `direct`.
9. The verification status of a merged record cannot exceed the support for its weakest retained factual detail. Prefer splitting verified and unverified details to one ambiguous composite record.
10. Preserve competing readings and timestamps as `conflict` until an original source resolves them. Use `contradicted` only after applicable original evidence refutes the claim; absence of visible evidence alone is normally unknown. Store the correction as a new record, link the superseded record and explain the decision. Repetition across Ask sessions and AI confidence are not resolution criteria.

## Timing evidence

An Ask link and its successful playback jump establish a proposed location. They do not establish that the described event occurs there. Preserve this distinction in raw evidence. Switch a record to `temporal_basis: source` only after observing the claim at a defensible source timestamp.

Use point timestamps (`start_ms == end_ms`) for a single observed frame. Do not extend a frame observation to the whole query window. Action, duration and sound claims need appropriate interval evidence. Unknown bounds stay null; never use the query start/end as fabricated event bounds.

## Accounting

Each merge-map entry contains `input_record_id`, `canonical_ids`, `disposition` (`retained`, `merged`, `superseded`, `unresolved`) and `reason`. A superseded item points to the verified correction; an unresolved item remains available for the uncertainty report. No source observation disappears without a disposition.

Every input has exactly one mapping with at least one existing canonical target and a concrete reason. Retain all input source/caption IDs across its targets. `unresolved` still points to retained canonical uncertainty records; it is not permission to drop their content. Use [independent semantic review](semantic-review.md) to compare information, provenance and uncertainty across each mapping; ID coverage alone cannot detect a shortened or distorted merge.

For two windows showing the same battery label, merge the shared occurrence only after matching the scene and time. Keep a disputed digit as a conflict. If the label appears again later, keep that second occurrence. “Mentioned in two answers” is not a verification method.
