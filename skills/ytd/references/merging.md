# Timeline merge

Keep raw evidence and per-window records immutable. Create a distinct canonical timeline with stable IDs and references to all contributing evidence and source records. Changes can be replayed from inputs.

1. Normalize time units and speaker/entity identifiers without changing original text or evidence. An uncertain speaker identity remains uncertain. Match caption records by original source ID.
2. In overlap regions, compare event category, entities, meaning, temporal intersection, sequence and source anchors. Do not merge records merely because the text is similar or their windows overlap. Only merge observations of the same actual occurrence.
3. For duplicates, retain the union of supported details and provenance. Preserve source-specific claims that disagree and mark them as conflicts. Keep genuinely separate repeated actions and statements at different times. A continuing action across windows may be one record only when continuity is supported.
4. Prefer direct audiovisual evidence for audiovisual claims, and original verified caption/transcription for speech wording. Ask responses may suggest evidence but do not outrank directly observed facts. If timestamps differ, retain the original ranges and record the narrowest defensible range or uncertainty. Re-query disputed intervals using available independent evidence; otherwise leave conflict unresolved.
5. Rejoin utterances split by caption segmentation without omitting words or changing the speaker, and keep all original caption IDs. Mark gaps and overlaps between speakers. Do not paraphrase a caption as a quote.
6. Sort known events by absolute start time. Retain simultaneous events as separate records with shared time; avoid inventing an order. Records with unknown times stay associated with their known scope and are described as such, not assigned fabricated times.
7. Track each input record as merged, retained, superseded by verified correction, or unresolved; attach reason and canonical IDs. No supported information is discarded without an audit trail. Store merge mapping separately in `merge-map.jsonl`.

Example: two windows both identify the same 08:18 battery label, one reading 5000 mAh and one adding 3.85 V. If evidence supports both, retain both values in one event or linked records. If an identical label reappears at 16:20 after a scene transition, keep it as a separate occurrence. If 5000 and 5500 mAh conflict at the same occurrence, record and investigate both readings; do not choose by plausibility alone.

## Claim-level acceptance

Only merge observations after assigning claim-level verification status. Do not combine a verified visual fact with an unverified action or interpretation into one confirmed record. Match by actual verified occurrence, not Ask's possibly incorrect time. Separate uncertain portions and preserve provenance. Multiple overlapping Ask answers are the same model/source family and cannot elevate status. If suitable direct evidence contradicts a candidate, keep the candidate as contradicted and link a verified correction where available. If it only fails to establish the claim, retain it as unverified. Never discard a direct observation merely because Ask omits it. Preserve actual repeated events at distinct times.

Keep `merge-map.jsonl` accounting for every raw candidate atom, with status and canonical record IDs. Keep Ask-only, inferred, conflicting, contradicted and unavailable records out of the confirmed narrative; retain them in `unverified.md` and `validation.md` with affected time ranges.
