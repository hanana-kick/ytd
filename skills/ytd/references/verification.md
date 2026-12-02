# Independent claim verification

## Evidence and provenance

Use the v0.3 timeline and evidence schemas linked from `SKILL.md`. Both JSONL formats require `schema_version: "0.3.0"`. Preserve raw artifacts under `evidence/` and index them in `evidence.jsonl`; `artifact` identifies a saved capture, raw response, source text or observation log with retrievable source anchors. Never invent captures or payloads.

A registry entry has `id`, `kind`, `artifact`, nullable `start_ms`/`end_ms`, and `video_id` for whole-run auditing. Kinds are `caption`, `caption_track`, `ask_response`, `video_frame`, `video_interval`, `audio_interval`, `metadata`, and `inference`. A complete selected caption track records `complete: true` and `track_id`, backed by its preserved artifact. Include retrieval/source details and limitations when known. The original video's identity and duration belong in `metadata.json`.

- A frame is a point: start equals end. Video/audio intervals describe continuous observations actually made, not the space between sampled frames.
- An Ask entry's times identify the recoverable actual submitted scope, not source observation. Preserve intended `requested_start_ms`/`requested_end_ms` separately. Invalid input can have null actual scope but cannot support a non-gap claim; verified input requires its actual scope. Preserve the exact prompt, associated response, session, input readback and result through the [run commands](run-workflow.md#reserve-and-reconcile-ask).
- Caption entries use the original caption IDs and timing. Each timeline `caption_id` must also be present in `source_ids`.
- `verification_evidence_ids` must be a subset of `source_ids`. Ask, external context, model agreement and metadata cannot independently verify a timed audiovisual claim.

## Claim kinds

Split appearance, motion, text, speech, identity and interpretation into independent claims. Keep `type` as the timeline category and use `assertion_kind` to specify what is being established. The canonical values are below. Verified dialogue requires `caption_text`, `spoken_words` or `reported_event`.

| assertion_kind | Suitable confirming evidence and treatment |
| --- | --- |
| `caption_text` | Original `caption`; confirms the track wording, not audible words or speaker identity |
| `spoken_words` | `audio_interval`; actual audio inspected and words aligned |
| `reported_event` | `caption` or `audio_interval`; write an attributed statement, never claim the described event was independently seen |
| `static_visual` | Readable `video_frame` or observed `video_interval` at the claimed time |
| `motion` | `video_interval` spanning the change; endpoints alone do not establish the motion |
| `speaker_identity` | `video_interval` or `audio_interval` with an explicit identifying cue; use a separate context record and preserve the cue |
| `on_screen_text` | Legible `video_frame` or `video_interval`; check text, digits and placement individually |
| `non_speech_audio` | Actual `audio_interval`; a silent screenshot or missing audio is not evidence of silence |
| `metadata_context` | Diagnostic context only in the timeline; verified source metadata belongs in `metadata.json` |
| `inference` | Remains explicitly unverified; do not promote interpretation by repetition |
| `gap` | Missing information with the affected scope and reason |

A verified or caption-only narrative record must not smuggle an unverified identity into its `speaker` field. Use `speaker: null` for unknown identity, keeping neutral labels and uncertain turn attribution explicitly in notes/content. To assert a named speaker, link the independently verified `speaker_identity` record through `related_record_ids`. A title, guessed voice, automatic caption or repeated Ask answer does not establish identity.

## Independent source inspection

1. Inspect each disjoint coverage cell independently of Ask's candidates. Review actual available source ranges to discover omitted UI, text, events and simultaneous details. No fact is excluded solely because Ask did not mention it.
2. For a candidate timestamp, confirm the correct video, actual player clock and loaded source. Record clock resolution; a whole-second display does not establish millisecond precision. Preserve link target, requested scope and observed time as distinct evidence.
3. Compare each atomic claim to the relevant modality. A visible helicopter does not establish landing; a circle of people does not establish leadership. Distinguish a name tag from a sign, a HUD phone from a physical phone, and player captions from burned-in text.
4. Set `verified` only for the specific claim supported by applicable original evidence. Keep `origin: ask` after confirmation. A static frame verifies only its point; interval evidence must contain the claimed span.
5. Use `unverified` when unassessed/insufficient, `conflict` for unresolved disagreement, and `contradicted` only when applicable original evidence refutes the candidate. Lack of visibility usually leaves a claim unknown. Preserve the candidate and refuting evidence in the audit trail.
6. Keep verified portions of mixed candidates, create separate unresolved atoms, and link corrections to superseded records. Inspect what the source actually shows instead of only deleting AI mistakes.

## Timing and narrative admission

Use `temporal_basis: ask_link` and approximate precision for unconfirmed AI locators. Use `source` only at the source's actual timing precision. If only the requested window is known, leave event times null and use `scope_only`/`unknown`. Do not stretch a caption or frame to its parent query.

Render independently verified claims and faithfully labeled caption wording in the main narrative. Keep Ask-only, inferred and unresolved claims in `unverified.md`; contradicted claims are rejected audit records, not alternative facts. Show gaps in their chronological locations. Preserve meaningful repetition and simultaneous events.

## Whole-run audit and legacy data

Use `audit.mjs` and `check-timeline.mjs` for focused structural diagnosis. Final delivery requires Node.js 18+ and the integrated gate in [validation](validation.md), including current [semantic review](semantic-review.md). The code checks references, actual saved artifacts and declared review freshness; it cannot perceive media or independently prove that claims are true. Keep source inspection separate from record-to-prose comparison.

Create the required JSONL files even when a stream has no acquired records; use an empty file and explicit coverage/metadata limitations. An empty caption file does not establish silence or absence of speech.

The v0.2 format is preserved in `assets/timeline.v0.2.schema.json` and `scripts/audit-v0.2.mjs`. It uses the old `status`, `assertion_kind: utterance`, nested `verification` and per-file evidence kinds. Use its audit only on old runs.

For migration, preserve the old run, create a new registry and recheck original evidence. Do not rename `directly_verified` to `verified` without evidence. Map actual caption wording to `caption_text`; verified audible words require `spoken_words` with audio. Retain `contradicted` decisions and original refuting sources. Metadata-only facts move to metadata. Rebuild document/coverage mappings for the new contract.

If original discovery provenance or actual submitted text cannot be reconstructed, do not invent it. Keep the old artifact as historical evidence and, where possible, make a new direct record from a fresh original-source check. Reassess unsupported assertions or leave them unverified.
