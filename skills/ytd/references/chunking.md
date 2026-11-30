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
