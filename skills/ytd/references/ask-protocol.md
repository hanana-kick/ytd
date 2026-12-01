# YouTube Ask prompts

Use Ask to discover candidates to check against the original source. Follow [browser handling](browser.md) for input readback, actual-message/response pairing and source navigation. Apply the total-submission limit and stop conditions in [chunking](chunking.md). Verify claims with [the independent verification guide](verification.md).

## Primary-chunk cross-check (one combined submission by default)

After collecting available captions and provisional source observations, submit one combined question for each primary chunk's absolute range. This is the required default, not an optional fallback. Use compact time-stamped notes rather than duplicating a whole transcript. If a source is unavailable, still ask for accessible categories; never invent provisional observations.

> Examine only {start}–{end} of this video (absolute playback time, exclusive end). Cross-check these provisional time-stamped records against the information you can actually access: {concise preliminary records or "not yet available"}. Identify omissions, discrepancies, uncertain details and unsupported times. Propose additional chronological information about events, speakers and dialogue, actions, visual details, on-screen text and non-speech audio, including minor details and repetitions. Distinguish what is shown or said from events merely discussed or inferred. Give supported timestamps. Do not assume the notes are correct, repeat them as proof, summarize the interval or impose a fixed item count. State inaccessible categories and the stopping point if truncated.

Save the exact prompt and reply; compare with the provisional records and check each material addition/discrepancy against original evidence. Agreement with supplied notes is not independent confirmation. A valid reply performs the minimum Ask cross-check even when more source inspection is needed. Keep unsupported additions as candidates.

When an explicit usage/rate/quota limit occurs, record it, skip all remaining Ask calls in this run and continue other evidence routes without waiting or retrying. Distinguish submitted errors from unsubmitted `skipped_quota` windows.

## Focused follow-up request (only for a specific unresolved issue)

Substitute absolute playback times, using an inclusive start and exclusive end. Use the source language or another supported language and preserve the actual submitted text.

> Examine only {start}–{end} of this video, using absolute playback times. List the information available in the requested category chronologically, including minor details and repetitions. This is extraction, not a summary: do not select highlights or impose a fixed number of items. Provide only timestamps you can support. Separate video-supported details from inference or outside information. State unreadable, inaccessible or uncertain information. Do not invent quotations, identities, times or actions. If the response is cut short, state where it stops and which part remains unprocessed.

Add one focused request from the table only if a targeted follow-up is needed and Ask remains available. A response is a candidate index, never proof that the requested interval was fully inspected.

| Category | Focused request |
| --- | --- |
| Events and context | Locate every distinct situation, discussion change and scene transition. Distinguish events visibly happening from events merely discussed, recalled or planned. |
| Speakers and dialogue | Locate speaker turns, interruptions and overlapping speech. State the source cue for each proposed attribution; use original captions/audio for wording. Do not guess identity from a title, plot or previous response. |
| Actions | Locate changes in posture, movement, gestures, object manipulation and demonstrations. State what is observed before/after and whether the intervening change is actually established. |
| Visual information | Locate objects, layout, images, diagrams, comparisons and changes. Preserve readable labels, axes, values, colors and spatial relationships that convey information. Do not infer roles, motives or unseen objects. |
| On-screen text | Locate readable text, code, formulas, tables, units and numbers. Distinguish in-scene signs, name tags, HUD/UI, burned-in captions and player caption overlays. Mark unreadable characters; do not complete them from expectation. |
| Non-speech audio | Locate audible music changes, laughter, ambience, effects and meaningful pauses. State when audio evidence is unavailable. An object on screen does not establish its sound. |
| Gap discovery | Compare current records with the requested range/category and propose missing items or uncertain claims. Additions remain new candidates until independently checked. |

## Neutral local repair

> At {time}, or within {small_range}, describe the observable evidence for {neutral target, such as the aircraft's position relative to the ground or the UI visible on screen}. Separate what can be seen/heard from what cannot be determined. Provide only source-supported times.

Do not supply the expected answer or ask the model merely to defend its earlier claim. Same-model correction and agreement across sessions are not independent evidence.

Split dense or truncated answers using the single set of defaults in chunking. Do not reuse a calibration cap such as “top five” or “one event per minute” during production. Shorter windows are not proven to improve accuracy, and explicit access limitations must not trigger endless subdivisions.

## Preserve and normalize

Save the exact submitted text, associated full response, link labels and actual targets when exposed, input-verification result, session, requested category/range and completion state. A corrupt or unpaired submission is diagnostic evidence only. Keep rejected and out-of-scope details in the raw artifact; recheck the correct range before assigning an event there.

Split each bullet into separately checkable claims. A correct object description does not confirm an attached action or speaker role. Use proposed timestamps as locators with approximate precision until the original source establishes the actual time. Follow verification for admission to the narrative.
