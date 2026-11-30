# Independent claim verification

## Source and claim model

Record evidence in `evidence/<id>.json` (and optional referenced local captures) with stable `id`, `kind` (ask, frame, sequence, audio, caption, metadata, external), `video_id`, requested scope where relevant, actual observed timestamps or interval when known, retrieval time, and source/payload references. For Ask also store the actual submitted prompt, associated response, and original link targets. For frames, record actual player clock after seek, frame path and clock precision; for sequence/audio, record observed start/end and the evidence path or reproducible source location. Do not fabricate an observation or treat buffering, an unrelated tab, a playback UI or an Ask timestamp as a captured frame. Captions in `captions.jsonl` use unique `id`, original text, track/language, source and timestamp fields. Refer to those IDs for caption evidence. External context cannot establish what occurred in the video.

Normalize each record using the timeline schema. `assertion_kind` identifies what needs proving. Split appearance, motion, text, reported statement, speaker identity and interpretation into separate atoms; a partially true statement must not be accepted wholesale. `verification` contains `method` (none/frame/sequence/audio/caption/metadata), independent `evidence_ids` and reason `notes`. All verification IDs must also be linked in `source_ids` or `caption_ids`. Do not use an Ask response or another model's agreement as an independent verification ID.

| Claim | Minimum suitable source |
| --- | --- |
| Visible object, color, position, arrangement | Correct-time frame or observed sequence |
| Text, numbers, label placement | Legible correct-time frame or observed sequence |
| Motion, action, state transition, duration | Observed sequence covering the change; a still alone is insufficient |
| Non-speech sound | Actual audio/AV playback covering the sound |
| Speaker identity | Direct sequence/audio evidence with identifying cue; distinguish attribution from certainty |
| Verbatim original caption | Actual original caption track and timing; this supports the caption wording, not necessarily perfectly transcribed speech |
| Verified spoken words | Actual audio, aligned to caption if available |
| Event stated in dialogue | Original caption or audio, expressed as an attributed statement, not an independently observed event |
| Video metadata | Actual watch page/source metadata |
| Inference | Remains inference, never a directly verified observation |

## Independent inspection

1. For each cell independently inspect available authorized source playback, not only candidate timestamps. Capture representative and changed frames; for actions inspect the preceding/following sequence. Record inspected times and what is unavailable. This discovers omissions by Ask, including static UI and text, brief events and simultaneous details.
2. For each Ask candidate, seek the cited time with the normal player UI. Wait for the requested time to load; confirm video ID, actual playback clock and visible content. Capture only the relevant player or use authorized source frames. If the clock differs, record actual time and re-check. Do not assume a link verified its assertion.
3. Compare each atom to the appropriate source. A visible helicopter does not prove it is moving. A floating name label is not a wall sign. A phone-shaped HUD does not prove a person is holding a phone. A group facing one direction does not prove who leads it. Mark attributes with insufficient evidence separately.
4. Classify: `directly_verified` for direct evidence meeting the required modality; `caption_supported` for actual caption-backed utterance/reported statement; `ask_reported` for uncorroborated Ask candidates; `inferred` for interpretation; `conflict` for unresolved evidence disagreement; `contradicted` for a candidate contradicted by suitable independent evidence; `unavailable` for missing information. A lack of visibility is normally unknown, not a proof of absence. Preserve original candidates even if contradicted.
5. Correct unsupported atoms by collecting what can actually be seen/heard, rather than merely deleting all uncertain rows. Keep correction and original candidate IDs linked. For example retain an independently verified parked vehicle and leave its claimed motion unresolved. No fact is removed solely because it was absent from an Ask answer.
6. Admit only directly_verified and caption_supported records as confirmed narrative. Retain unresolved candidates and their original provenance in `unverified.md`; disclose relevant gaps in the main document. Contradicted claims are audit records, not alternate facts. No suitable independent modality means partial status. A user may request an explicitly labeled unverified account, but it must never be represented as a verified full reconstruction.

## Timestamp handling

Requested range, Ask link target, actual player clock and supported event interval are separate fields/concepts. Use observed timing precision; a UI displaying only whole seconds does not establish millisecond-level event timing. Leave event end unknown unless supported. When a sequence verifies movement, do not extrapolate beyond the observed range. Store the initial candidate scope and the final verified time separately via evidence/related record links.

## Structural validation

Run `node scripts/audit.mjs <output-directory>` if Node is available. It verifies that independently supported records link to compatible evidence types, unknown/rejected records are not marked confirmed, required coverage cells exist, and IDs/time intervals are consistent. It cannot read the truth of pixels or speech from JSON. The agent must actually inspect the evidence and final prose. If Node is unavailable, check the same conditions manually; no mandatory runtime dependency.

### Interoperable audit fields

- `metadata.json`: include `video_id` and integer `duration_ms`; optional `coverage_cell_ms` defaults to 60000.
- `evidence/<id>.json`: `id`, `video_id`, `kind` are required. For frame use integer `observed_at_ms`; for sequence/audio use `observed_start_ms` and `observed_end_ms` (half-open actual inspected range). Keep payload references and actual clock resolution. Caption rows in `captions.jsonl` carry `id`, `start_ms`, nullable `end_ms`, text, language and original track source. Use one unique ID per source entry across both locations. Create an empty captions file if unavailable, recording the limitation in coverage/metadata.
- For a frame-backed atom, its start is the observed instant (record precision as approximate if the source is rounded). Do not assign duration from one frame. For a sequence/audio-backed atom, verification interval must contain the claimed interval. If an event's duration needs more evidence, use the observed sequence, not a pair of isolated unrelated frames. For a caption-backed atom, align to the caption start/end; preserve separate atoms for separate caption segments rather than stretching a single caption's evidence.
- An accepted record has exactly one verification method (the appropriate independent modality), with IDs of that kind. Additional corroborating sources can be linked in source_ids without changing the verification method. All records, even unsupported ones, need a reason in verification.notes. Use method none and empty verification evidence when no independent check was possible.
- `coverage.jsonl` and `document-map.jsonl` follow the chunking and writing references respectively. Coverage status expresses the collection method's completion, not source completeness. Create the output files before running the optional audit. When migrating v0.1 output, re-verify claims and rebuild coverage rather than simply labeling prior Ask answers verified.
