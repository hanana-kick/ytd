# Browser interaction

## Select and inspect the supported interface

Prefer an available service connector or browser-control capability that supports the needed operation. Follow that tool's own interaction rules. Use a relevant existing YouTube tab or open the requested video in a dedicated tab; do not inspect unrelated tabs or accounts. Preserve the user's existing session and playback position where the available tools permit it.

Identify controls from the current rendered page or accessibility state. Record the actual video ID before opening Ask, and check it again after navigation. Use the visible Ask interface, caption controls and player. Do not call undocumented internal endpoints, extract session secrets or bypass access/quota controls. When a required login or manual step blocks access, follow the tool's handoff procedure and save progress.

## Submit one verified prompt at a time

Reserve the intended request with `run.mjs ask-start` before sending and reconcile it with `ask-finish` afterward; see [run workflow](run-workflow.md#reserve-and-reconcile-ask). These commands do not operate the browser. A surviving reservation after interruption must be reconciled from actual UI evidence before another send.

1. Inspect a fresh page state and locate the Ask input and send control. Distinguish the Ask input from search, comments and other editable fields.
2. Use the browser tool's text insertion/fill/paste operation. Prefer Unicode text insertion over simulated character-by-character keystrokes, which can be altered by an input method editor.
3. Read back the input after the UI updates. Compare it to the intended prompt, allowing only line-ending normalization. Confirm the video, requested interval, language, punctuation and complete prompt text. Never accept a merely enabled send button as verification.
4. If text is missing, duplicated or corrupted, clear this input and correct it once with the supported text-insertion method. Read it back again. If it still cannot be verified, stop this Ask attempt and record the failure.
5. Submit once. Wait for completion according to the tool's normal mechanism, then pair that exact sent message with its response. Capture the message, associated response, timestamp link labels and actual targets when exposed, and any error/truncation indicator. Do not attach a stale or previous reply to the new prompt. Check the sent message against the intended prompt again.
6. Save the immutable interaction artifact with its session ID and input-verification result. Mark corrupted or unverifiable submissions invalid and exclude them from claim extraction and valid-input accuracy/repeatability metrics. Report their count separately and retain them for diagnosis. They still count toward total submissions and the request budget.

Do not overwrite the system clipboard by default. If a documented tool requires clipboard transfer, follow its rules and protect existing user clipboard data without printing or persisting that data. Do not introduce operating-system-specific automation scripts as a requirement for this agent-neutral skill.

An input repair is not a new independent trial. Closing the panel may preserve its conversation; do not call it a fresh session unless the interface confirms that. When testing repeatability, use the identical verified prompt, record whether earlier messages remain, and compare independent source evidence before judging correctness.

## Usage limit handling

If the watch-page UI reports an Ask usage, rate or quota limit, preserve the error and distinguish a rejected submission from a request not sent. Disable Ask for the rest of the run. Record the blocked window and mark subsequent unsubmitted primary windows `skipped_quota` in the plan. Do not wait, retry the limit or switch sessions/accounts. Continue available transcript and original-source collection and writing; do not pause the entire task because Ask is unavailable. A modality-specific refusal is not a global usage-limit message.

## Capture source evidence

Follow a timestamp link or seek using supported player controls. Confirm the resulting playback clock and allow the intended frame to load before capturing. Separate navigation success from claim verification. Capture only the relevant player/source region where supported; record occlusion, resolution limits, caption overlays and the measured playback time.

For motion or sound, observe the relevant temporal source through a tool that actually exposes video/audio. A still image, player progress, transcript or Ask response alone does not establish movement, speech delivery or non-speech audio. Record available evidence points and intervals without filling the space between samples.

Pause or restore only playback state changed for this task when feasible, retain the useful evidence page for review as the browser tool requires, and checkpoint before leaving the browser activity. Do not submit comments, reactions or other unrelated actions while collecting evidence.
