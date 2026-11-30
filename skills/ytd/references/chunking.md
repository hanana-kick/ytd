# Temporal chunking

Use milliseconds for machine-readable timestamps. Display `HH:MM:SS.mmm` as appropriate. `D` is video duration, `C` window duration, `O` overlap. All are positive integer milliseconds except `O` may be zero. Require `D > 0` and `0 <= O < C`.

```text
start = 0
while start < D:
    end = min(start + C, D)
    emit [start, end)
    if end == D: break
    start = start + C - O
```

For 600 s windows and 120 s overlap: `[00:00,10:00)`, `[08:00,18:00)`, `[16:00,26:00)`. A 27-minute video ends with `[24:00,27:00)`. Do not add a one-second offset: it reduces overlap. If the video is shorter than the window, generate just one window. For an ongoing livestream, obtain a bounded duration/snapshot first or request an end time.

Store window IDs (`c0001`, ...), absolute start/end, child windows if any, per-category collection status and evidence paths in `plan.json`. Accept `pending`, `collected`, `partial`, `unavailable`, and `failed`. Do not mark `collected` based solely on a successful response when its content is inadequate. An explicitly empty observation requires evidence that the modality was checked.

Assign each caption to all windows it intersects. Preserve the original start/end, source ID and original string; never clip the text or double-count it. For captions with only starts, keep the end unknown unless the source explicitly supplies it; use the next caption's start only as an estimated analysis bound, not an observed end. Caption lines spanning boundaries remain one underlying source record.

A window is a collection scope, not an event duration. Events and sentences are recorded using the finest defensible timestamps. A long event may cross windows. Retain its original event ID and bounds after matching. If an answer exceeds the window, do not silently clip or assign false precision; re-query or mark out-of-scope/uncertain.

If the response is incomplete, split the affected window into smaller overlapping subwindows, preserving the parent window ID. Retry until available evidence is sufficiently granular or repeated attempts show the method cannot provide further detail. Mark remaining gaps. Do not alter already collected source timestamps.

## Two-level collection plan (v0.2)

Root windows (600 s / 120 s overlap) are retained for context, chronology and merging. They are not the resolution at which visual completeness is judged.

Create canonical nonoverlapping cells anchored at video time zero: [0,60 s), [60 s,120 s), ... with the last clipped to duration. They exist independently of root-window overlaps. Track all seven categories for every cell: captions, events, speakers, actions, visual, on_screen_text, non_speech_audio. A root window may overlap several cells. Reuse independently observed evidence instead of re-querying an already verified occurrence. Never mark a cell complete merely because a root answer mentions its topic.

| Use | Default window | Overlap |
| --- | ---: | ---: |
| Context discovery and narrative alignment | 600 s | 120 s |
| Detailed events/speakers | 60 s | 10 s |
| Visual/action/text Ask follow-up | 30 s | 5 s |
| Dense changes or unresolved visual claims | 15 s | 3 s |
| Targeted boundary or detail | 5 s | 1 s |

These are starting parameters, not measured optima. Prefer independently observed source playback over excessive Ask calls. For an authorized source, inspect each cell using actual playback or sampled frames, refine around detected changes, and record the method, inspected intervals/instants and gaps. A static screenshot only establishes its visible instant. Use consecutive frames or playback for motion; use audio for sound. When only frame sampling is possible, default to at most 2 s between samples and tighten to 1 s or individual frames around transitions when supported; no finite sampling interval proves exhaustive visual coverage.

Escalate if a category is inaccessible, any candidate is unsupported, timestamps are missing/out of range, an answer is too coarse, or coverage has unexplained gaps. Re-query narrower ranges with a different, non-leading question; use fresh UI conversation when available and appropriate, otherwise record context carryover. A repeated claim from Ask remains one model source. Default to at most two targeted Ask retries per unresolved local range/category, then retain the gap or switch to authorized direct evidence. Do not evade service limits.

Coverage is stored separately in `coverage.jsonl`. For each canonical cell/category record `start_ms`, `end_ms`, `category`, `status` (pending/collected/partial/unavailable/failed), `mode` (none/ask_only/caption_track/sampled/continuous), `source_ids`, and `notes`. `collected` denotes completion of the stated collection method, not true recall. For sampled mode record actual sample timestamps in evidence files; for continuous mode document observed playback/audio ranges and any skipped periods. Ask-only cannot establish verified visual/audio coverage. All unknown and uninspected periods remain explicit.
