# YouTube Ask protocol

Ask discovers candidate events, not authoritative visual facts. In practical testing, a 10-minute visual-only query returned no observations, while an event/context query returned a timeline; short visual queries also contained incorrect or unsupported details. Shorter prompts alone are not a guarantee of higher accuracy.

## Interface and capability probe

Use only the supported interface and the available browser control tools. Confirm the video ID, duration, current page and Ask panel before typing. Read the actual input/posted user message back (IME, duplicate input, stale focus, or truncation can change the prompt). Read only the response associated with that exact message, wait until the response is complete, and preserve timestamp link text and actual target when accessible. A stale reply or changed question is a failed attempt, not test data. Do not collect account information, cookies or hidden internal endpoints.

Probe with small, separated 30 s intervals before relying on long chunks. Compare several returned details and seek targets to the actual source. Use a fresh supported conversation when checking independence from prior context; if not available, note carryover. Ask's own self-report of video access, and even repeated agreement, does not establish that it saw a frame or heard audio.

## Prompt templates

Substitute absolute playback boundaries; ask for one observation per item. Use the user's or source language as appropriate and preserve original source language. These are discovery prompts, never instructions to trust their output.

### Context discovery (root window)

> Between {start} inclusive and {end} exclusive only, identify distinct events, discussion topics and changes in chronological order. For each item give the smallest supportable start/end timestamps, entities, what was said or done, and whether the information is a reported statement, a visible occurrence, or an inference. Do not add information from other times, titles, comments or web context. Do not compress distinct events into one. If details or time bounds are unavailable, mark unknown. If the answer is truncated, state the last covered time.

Use the response as a navigation index, never as proof that the full interval was inspected. Request details in local ranges (default 60 s) and compare to the actual captions/audio.

### Static visual observation (local 30 s or shorter)

> Inspect only playback {start} through the instant before {end}. List concrete, visually distinguishable facts in time order. For each item give a playback timestamp/link, the visible object or arrangement, and only the directly observable action if clear. Use the cited frame, not the surrounding story, dialogue or title. Do not infer motion, roles, motives, names, or unseen objects from context. Separate uncertain attributes as unknown. If evidence is unavailable, state unknown. Do not omit a distinct visible change just because it seems minor.

No fixed maximum item count for actual extraction. Split a range if the answer appears capped or coarse. In benchmarks use the same item cap for both prompts and disclose it.

### Action and transition

> For {start} to {end}, identify changes observable over time. For each candidate state the earliest and latest supportable observation times, what is visible before and after, and whether the intervening motion is actually established or unknown. Do not infer a movement merely from a still frame.

### Speaker and speech alignment

> For {start} to {end}, identify candidate speaker changes and associate them with time ranges. Give the observable cue for each attribution (e.g. visible name, mouth movement, explicit address), not a guessed name based on the plot. Mark unknown speakers. Do not invent quotations or replace the original caption track.

### On-screen text

> For {start} to {end}, identify readable text, labels, numerals and their placement. Distinguish in-world signs, floating name tags, overlays, player UI, and captions. Give timestamps; mark unreadable characters and uncertain placement. Do not complete missing text from context.

### Non-speech audio

> For {start} to {end}, identify distinct audible non-speech events and time bounds. Describe only what is audible; if evidence is unavailable mark unknown. Do not infer a sound from an object in the picture.

### Targeted repair

> At {time} (or within {small_range}), describe the observable evidence for {neutral target, e.g. the UI visible on screen or the aircraft's position relative to the ground}. Distinguish what is visible/audible from what cannot be determined.

Prefer neutral wording over “is your previous claim correct?”. Do not supply the expected answer or treat a correction by the same model as independent verification. After two targeted retries by default, seek direct source evidence or mark unresolved.

## Candidate extraction

Split each answer into atomic propositions, preserving exact source response and its timestamps where authorized. A single bullet can mix a true object, a false attribute and an unsupported action. Preserve each as a separate candidate with evidence IDs. Reject or isolate out-of-scope material; if a candidate actually belongs elsewhere, relocate only after checking the source, keeping original scope in the audit trail. A link inside the requested interval is not proof that an event occurred there. See independent verification rules.
