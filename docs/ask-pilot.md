# Ask pilot: observations and limits

Updated: 2026-12-01 (Asia/Seoul)

This note records the exploratory watch-page Ask trial that motivated YTD v0.3.0. It is a qualitative design record, not a benchmark or a new controlled experiment. It does not publish a full transcript of the source video.

## What was attempted

Source: [YouTube video 8DlJF-zyVZo](https://www.youtube.com/watch?v=8DlJF-zyVZo), duration 40:48. Five submissions produced five replies in one exploratory session.

| Submission | Requested task | Observed response or issue |
| --- | --- | --- |
| 1 | Visual details in 00:00–00:30, capped at five items | The actual sent input included duplicated/corrupted text from input-method handling. The answer proposed several timed visual claims. This is an invalid-input trial. |
| 2 | Visual details in 16:00–16:30, capped at three items | The answer proposed room/people/bar details and asserted that it could inspect frames. Its assertion was not an independent capability measurement. |
| 3 | Recheck the proposed inventory and helicopter details near 00:04 and 00:17 | The answer said it lacked the full frames needed to confirm the details. |
| 4 | Visual-only information in 08:00–18:00, capped at ten items | The answer reported insufficient visual access. |
| 5 | General events/topics in 08:00–18:00, capped at five items | The answer returned timed topic candidates. This did not establish audiovisual coverage. |

Eight returned timestamp links were followed and point-in-time source frames were inspected. This can test navigation and some static claims. It does not establish motion, persistence, sound, complete range coverage or the total set of information in the video.

## What must not be inferred

- Receiving a reply is not successful extraction of all requested information.
- A returned timestamp inside the requested range is only syntactic compliance. A successful seek is only navigation.
- A point frame containing a helicopter cannot establish landing, hovering or a whole sequence. A group arranged in a circle cannot establish leadership.
- An AI assertion about its own access does not prove frame access or reveal the system's internal architecture.
- Repeated answers in a shared conversation are not independent confirmation. This trial did not measure repeatability across controlled fresh sessions.
- A long-range refusal does not show that 60-second or 30-second windows will work or are optimal.
- Fixed item caps prevent the trial from assessing exhaustive extraction. Production prompts remove those caps.

An earlier provisional interpretation counted five of eight point checks as exact and expressed 62.5% as an accuracy figure. **Do not use that figure as a quality claim.** The set included claims from a corrupted input, lacked a predefined independent reference and mixed static point checks with broader claims. The source-recall denominator was not measured. YTD therefore records source recall as unknown.

## Design changes in v0.3

Separate original provenance, verification status and temporal basis. Preserve submitted text and readback; exclude corrupt-input replies from claim extraction. Store source evidence separately and match the evidence modality and actual observation span to each claim. Keep Ask-only statements outside confirmed narrative.

Preserve 600-second/120-second-overlap context planning, with provisional 60/12 and 30/6 detail windows. Bound retries and stop repeatedly querying a modality that is explicitly unavailable. Record query status separately from observation status; retain frame samples as points. Trace every collected record through merging and prose, and report unavailable ranges as partial work.

The concurrent v0.2 source-inspection and coverage-audit work was retained, including disjoint 60-second audit cells and a legacy-format audit route. The v0.3 schema separates provenance from verification and explicitly versions the new registry.

The optional Node.js checker validates the declared structure and reference relationships. It does not inspect artifacts or turn this exploratory trial into a measured performance result.

## A future controlled evaluation

Use authorized videos with independently annotated dialogue, visual, action and audio units. Define units and scoring before running the extractor. Save the exact valid input and original-source comparison for each claim; report invalid-input submissions separately. Measure supported-claim precision, reference-unit recall and document preservation with their own denominators. Compare repeated runs with recorded session history and actual resets.

For an old/new comparison, keep the video, source access, annotation, prompts/settings and execution conditions controlled. Include dense scenes, overlapping speech, non-speech audio, repeated events and text/code displays. Report results by category and range instead of a single general accuracy number.

## External context

[YouTube's watch-page Ask documentation](https://support.google.com/youtube/answer/14110396) says responses can draw on YouTube and web information and may be inaccurate. This supports treating an answer as a candidate source; it does not determine which raw modalities were available in this particular session. This note concerns the watch-page feature, not the separate Ask YouTube search experience.
