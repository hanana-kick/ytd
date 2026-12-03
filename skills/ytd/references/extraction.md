# Evidence collection

## Check capabilities for this video

Record capabilities in `metadata.json` for this video, account/session, language and retrieval time; do not reuse another video's capability result.

1. Confirm canonical video ID, duration, caption tracks, Ask availability and actual video/audio access. A visible Ask button proves only the control exists.
2. Calibrate during the first two available primary-chunk cross-checks (one for a single-chunk video), comparing candidates with original observations at separated points/intervals. Separate short probes are optional and do not replace the per-primary-chunk pass.
3. Compare candidate details with independently inspected source evidence as specified in [verification](verification.md). Record supported, contradicted and unassessed claims separately.
4. Record which categories produced usable candidates and which could be checked independently. A plausible response and Ask's own assertion of frame access cannot establish capability.
5. Continue useful caption/context work when a modality is unavailable. Use another available, authorized source route within the user's existing authorization, or record a gap and a partial result.

Repeated answers, a new chat session and a second model reading the same answer are not independent confirmation. Do not calculate extraction recall from a few returned claims; the denominator of all source information is unknown.

## Metadata and captions

Record title, channel, publication date with precision/source, original description, canonical URL, `video_id`, `duration_ms`, retrieval time and caption language/type. Distinguish automatic/manual/translated tracks, dubbing, burned-in text and player caption overlays. Keep unknowns explicit. Metadata describes the source; it does not prove a timed event.

Use `run.mjs import-captions` with the selected track and explicit completeness, as described in [run workflow](run-workflow.md#import-original-captions). It saves immutable source/import artifacts, stable caption IDs, original-language text/timing, a `caption_track` record and matching `caption` registry entries. Keep the original description in metadata when acquired. Preserve original automatic captions when audio later corrects them; keep translations separate. Unknown cue ends remain null and do not extend observation coverage.

Claim complete caption coverage only with a preserved `caption_track` artifact whose `complete` and `track_id` agree with the selected imported track. A complete empty track establishes no cue in that track, not no speech; missing or partial track access remains explicitly incomplete. Keep `video_id` on every evidence entry and relative links to actual artifacts for the integrated [validation](validation.md) gate.

If no track is accessible, use authorized audio transcription when supported, recording that origin. Preserve negation, numbers, units, repeated speech, interruptions and technical notation. An Ask paraphrase is not a quotation. Use unknown speaker labels with explicit uncertainty; follow verification before asserting identity. A narrated past event belongs to the time of the statement, not an invented earlier playback timestamp.

## Candidate discovery and independent inspection

Read [browser handling](browser.md) and use the combined [Ask cross-check](ask-protocol.md) once for every primary chunk by default, even when captions/direct evidence are available. Compare with provisional records, preserve all submitted prompts and replies including failures, and add omissions as candidates. On explicit usage/rate/quota limits, skip all further Ask calls in the run, record the limit and skipped ranges, and continue other collection without waiting or retrying. A correctly seeking timestamp verifies navigation only. A requested range is not an observed range.

For every disjoint coverage cell, independently inspect the relevant original source, including portions Ask did not mention. Add supported observations even when absent from the AI answer. Inspect surrounding intervals for action and sound; retain screenshots as points. Do not infer continuous viewing from sampled captures.

Apply [claim verification](verification.md) to each atomic candidate. Confirm the intended source has loaded and the actual clock matches before capturing. Blank, stale, covered or unreadable captures are not confirmation. Preserve the original candidate, corrections, unresolved claims and explicit missing ranges.

## Preserve information before writing

Process every acquired caption cue and supported information unit; do not create a fixed-length summary of a chunk or retain only a prescribed number of events. Split dense source input into manageable chronological sub-work sets when model/context/output limits require it, preserving original source IDs, actual timing, minor exchanges, examples and genuine repetitions. Store each completed set before continuing; the per-window normalized records must not become a shorter substitute for the original material merely to ease downstream writing. The unchanged Ask call budgets are collection limits, not permission to discard acquired evidence.

## Normalize and checkpoint

Use the current timeline/evidence schemas from `SKILL.md`, keeping `origin`, `verification_status` and `temporal_basis` separate. An Ask-origin observation stays Ask-origin after original-source confirmation. Record an unconfirmed Ask locator as `ask_link` with approximate precision. If only the requested window is known, use `scope_only` with null event times. Ask evidence bounds are request scope, not inspected coverage.

After every completed or failed window/category, save raw evidence, registry entries, per-window `chunks/` records and actual coverage before proceeding. Use run commands for caption/Ask checkpoints instead of editing their ledgers manually. Preserve unresolved/contradicted candidates in canonical records and merge accounting; finalization generates `unverified.md`. Never replace an unprocessed range with a summary or an assertion that nothing happened.
