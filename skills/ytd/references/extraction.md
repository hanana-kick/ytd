# Evidence collection

## Metadata and captions

Use the watch page and supported tools. Record the source URL, video ID, title, channel, publication date (with source and precision), description, duration, caption language, automatic/manual caption status when known, and retrieval time. Preserve metadata in full only within applicable rights. Metadata is not evidence of an event's occurrence at a particular time.

Collect timestamped captions in `captions.jsonl` with a stable source ID, original text, original start and nullable end, language, track type and source. If no caption track is accessible, mark it unavailable; transcribe authorized audio if available. Never invent captions or treat Ask paraphrases as verbatim speech. For manually transcribed audio distinguish transcription evidence from supplied captions.

## Ask feature

Use the supported YouTube user interface. Check availability, allowed access and time-range handling before processing all windows. The interface is not an API, and prompting for a time window does not prove it was analyzed. Preserve the actual requested interval and exact response, where authorized, in `evidence/<id>.json`. Record any tool limitations, truncation, refusals, conflicting claims, or apparent absence of audiovisual grounding. Avoid repeatedly submitting identical prompts if access is limited; do not bypass quotas or controls.

For each window substitute absolute timestamps in this prompt prefix, then add one focused request below. Use the source language or another language understood by Ask; keep a copy of the actual submitted text.

> Analyze only the interval {start} to {end} of this video (absolute playback timestamps). This is an evidence extraction task, not a summary. Record every observed change or detail in the requested category in chronological order, including repeated events and details that appear minor. Give the finest timestamps you can actually support. Do not invent missing information, exact times, speaker names or quotes. Separate observed evidence from inference. State whether you can inspect the relevant visual/audio content and indicate any range or information you could not inspect. If the answer cannot fit, explicitly state where the response stops.

Focused requests (send separately or in small groups):

1. **Events and context**: places, visible entities, activities, changes, sequence, temporal relationships, scene transitions and context changes. Identify uncertainty rather than guessing why.
2. **Speakers and dialogue**: who is speaking at each time, visible indications, narration, interruptions, overlapping speech, responses, and attribution. Cross-check with the actual captions; Ask alone is not authority for verbatim quotations.
3. **Actions**: gestures, object manipulation, movement, position changes, demonstrations, screen interactions, expressions when discernible, and outcomes. Describe observable actions rather than inferred motives.
4. **Visual information**: objects, layout, images, diagrams, graphs, charts, slides, comparisons, technical demos, camera framing and relevant visual changes. Preserve observable values, axes, labels, colors, spatial relationships and sequences when they convey information. Mark unreadable details.
5. **On-screen text**: all readable labels, subtitles not already captured, slides, UI text, code, formulas, tables, prices, units and numbers. Record where and when each appears. Quote exactly only if verified and authorized.
6. **Non-speech audio**: music presence and changes, audible laughter, pauses, ambient sound, sound effects, tone changes when perceptible. Do not invent instrumentation or lyrics; record unsupported audio access explicitly.
7. **Gap check**: provide the current window's record IDs and coverage, then ask what time-bounded observations were missed, what claims cannot be supported, and whether any ranges cannot be assessed. Never treat a self-check as independent validation.

Prefer separate questions when density is high. For detailed demonstrations and slides, narrow windows around changes; retain static content and its visible duration once verified. Capture independent audiovisual evidence when available and authorized. Do not hallucinate frame-by-frame access or label Ask claims as direct observations.

## Normalization

Convert collected evidence into typed atomic timeline records following `assets/timeline.schema.json`. An atomic record contains one information unit or closely linked fact that can be individually verified. Maintain source IDs for every record. Preserve verbatim utterances from authorized captions or verified transcription; mark uncertain text or speaker labels. Use stable generic speaker labels (e.g. Speaker A) when names are not established. A visual event may be simultaneous with dialogue; retain both.

Timestamp precision: use `exact` only for a timestamp directly supported by source evidence; `approximate` when approximate; `unknown` if only the window is known. With unknown time, leave event start/end null and retain the window scope. Do not fabricate a point timestamp to satisfy the schema.
