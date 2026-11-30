# Document writing

Write from the canonical timeline in source order. Preserve all supported information, qualifications, negations, examples, numbers, units, technical notation and genuine repetition. Do not compress to highlights or reorder events into an essay by topic. Use headings for actual scene/topic boundaries and fine-grained timestamps where needed.

## What enters the narrative

| Record | Treatment |
| --- | --- |
| Independently verified claim | Render every supported detail with source-linked timing |
| Caption-supported dialogue | Preserve the track text or faithful translation; identify automatic/uncertain transcription and unknown speakers |
| Ask-only claim or inference | Keep in a separate “Unverified observations” section with its origin and proposed time; do not state it as an event that happened |
| Conflict | Present the unresolved discrepancy where needed and in the uncertainty section; do not choose a plausible answer |
| Unavailable category/range | Add a local gap notice and retain the affected range in validation |
| Contradicted claim | Keep in `unverified.md` as rejected, with the original and refuting evidence; it is not an alternative narrative fact |
| Superseded error | Render the verified correction; retain the original claim and correction mapping in the audit files |

Use `verification_status: verified` only for the specific claim actually checked. A verified room description does not establish a speaker's identity, leadership role, motive or emotion. Record a person's reported explanation as their explanation. Do not equate a character in a game, a narrator and the streamer unless source evidence establishes the relationship.

## Dialogue and audiovisual details

Use quotation marks for exact source wording, with an automatic-caption or uncertain-transcription label when appropriate. An Ask paraphrase is never a verbatim quotation. Translations preserve uncertainty and the original evidence; preserve names in the source script when their reading is uncertain. Correct a caption only from applicable source evidence and keep its original text.

Interleave simultaneous visible actions, displayed text and speech. Use tables for actual tables and code blocks for observed code without omitting rows or lines. Mark unreadable characters rather than completing them from domain knowledge. Describe visual relationships in words. Do not infer motion from one frame, identify a melody from silent frames, or report absence of sound when audio was unavailable.

Write the actual time of a past-event discussion, and attribute that account to the speaker. Do not transform what a character says happened elsewhere into a newly observed scene at the discussion timestamp.

## Mapping and long outputs

Write `document-map.jsonl` entries with `timeline_id`, `caption_ids`, `section_anchors`, and `disposition` (`rendered`, `uncertainty`, `gap`, `superseded`). Map every canonical record, including unresolved and contradicted records. Link uncertainty entries to `unverified.md` anchors. Include a reason and correction reference for a superseded item. Verify the prose itself, not just ID presence. Every supported caption must be faithfully represented, either as source wording or requested translation.

Write sections to disk incrementally using the timeline, not an earlier generated summary. Retain adjoining context to join sections while removing only overlap-generated duplicates. When a response limit interrupts writing, checkpoint the last completed record and continue. Never shorten the remaining video to fit.

Use [the template](../assets/document-template.md). State the scope and gaps at the beginning; keep detailed evidence accounting in the accompanying files. A readable narrative must not conceal unprocessed ranges or imply the entire video was independently observed.
