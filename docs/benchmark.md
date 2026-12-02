# Real-source sampled-frame benchmark

This benchmark uses six directly inspected frames from an existing **Big Buck Bunny** film excerpt. It measures preservation of **19 annotated information units at those six points**, plus the support of separately extracted candidate claims. It does not measure full-video recall, speech/audio extraction, motion, narrative preservation or YouTube Ask quality.

## Source and rights

The [source manifest](../benchmarks/big-buck-bunny-opening/source-manifest.json) pins a Renesas mirror commit and the 19,068,285-byte MP4's SHA256. The mirror [documents its original source and conversion](https://github.com/renesas-rz/media/blob/fd3241d805004ed4ed1bb1a882adcf34989207de/Big_Buck_Bunny/README.md): the first 30 seconds of the existing Blender film, converted to H264 at 30 fps with copied audio. The video stream lasts 30,000 ms; the audio/container lasts 30,016 ms. No media was generated to stand in for a real extraction task.

The [official project license](https://peach.blender.org/about/) permits film excerpts under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Required attribution and the sample transformations are retained in [ATTRIBUTION.txt](../benchmarks/big-buck-bunny-opening/ATTRIBUTION.txt). The project has separate logo/trademark and DVD-artwork exceptions; this benchmark grants no trademark rights. Video and PNG binaries are downloaded or derived in a temporary directory, not committed.

## Reproduce the source samples

Node.js 18+ is sufficient for downloading, SHA256 verification and scoring. `ffmpeg` and `ffprobe` are optional external tools used only when extracting benchmark frames; YTD's normal helpers do not acquire this dependency.

```sh
node scripts/benchmark.mjs prepare --frames
```

The command downloads the pinned URL, validates byte count and SHA256, checks video metadata, and extracts frames at **5, 10, 15, 20, 25 and 29 seconds**. It prints a unique OS temporary directory containing the MP4, six PNGs, attribution, a source manifest and `prepared.json`. To reuse an existing downloaded source:

```sh
node scripts/benchmark.mjs prepare --source /absolute/big_buck_bunny_1080p_30fps_30s.mp4 --frames
```

Omit `--frames` to acquire and verify the source without FFmpeg. A failed download/hash check exits nonzero and never produces `prepared.json`. A mismatching local source is rejected before it is copied. The video SHA256 is the stable acquisition identity. Different FFmpeg builds can produce different PNG bytes; `prepared.json` records actual hashes and whether they match the reference images. A different image hash requires renewed source inspection and corresponding annotation/judgment provenance; it must not silently inherit prior frame judgments.

## Independent extraction and source adjudication

The retained [reference units](../benchmarks/big-buck-bunny-opening/reference-units.jsonl) were written by an AI agent that directly inspected the six source PNGs. They are a predefined partial annotation, not human-validated exhaustive ground truth. A separate fresh agent inspected only the six frames and their timestamps, without receiving the references, and produced the retained [98 candidate claims](../benchmarks/big-buck-bunny-opening/predictions.jsonl). Candidate text is retained unchanged, including any mistakes or extra details. The exact prompt, task conditions and model-version unknowns are in [trial-provenance.json](../benchmarks/big-buck-bunny-opening/trial-provenance.json); regenerated frame hashes and FFmpeg version are in [preparation.json](../benchmarks/big-buck-bunny-opening/preparation.json).

This is an independent frame-description baseline using real media, **not a full YTD workflow trial**. The extraction task did not invoke the browser/Ask pass, continuous video/audio observation or final narrative writing. Those workflow dimensions remain unevaluated.

Separate sessions reduce answer leakage; AI-written references and an AI reviewer can still share errors. No old/new skill comparison or repeated-run variance measurement was performed.

For another trial, keep reference annotations hidden from the extractor. Save the exact extraction prompt, execution conditions, source/frame hashes and unedited candidate output. Have a separate reviewer inspect the actual frames, then assess **every** reference and candidate. Do not derive correctness from word overlap, another Ask reply, or agreement between generated answers.

The adjudication JSON has this contract:

```json
{
  "schema_version": "1.0",
  "dataset_id": "big-buck-bunny-opening-sampled-visual-v1",
  "source_sha256": "SHA256 of the original MP4",
  "reference_sha256": "SHA256 of the exact reference JSONL bytes",
  "prediction_sha256": "SHA256 of the exact candidate JSONL bytes",
  "reviewer": {
    "id": "identified-reviewer",
    "kind": "ai_agent",
    "method": "direct_frame_inspection",
    "independent_of_extractor": true,
    "notes": "Actual inspection method, independence and limitations."
  },
  "reviewed_frames": [{ "frame_id": "frame-01", "sha256": "SHA256 of the inspected PNG" }],
  "references": [
    { "reference_id": "ref-001", "status": "matched", "prediction_ids": ["pred-00002"], "reason": "Source-based matching rationale." }
  ],
  "predictions": [
    { "prediction_id": "pred-00002", "status": "supported", "frame_ids": ["frame-01"], "atomic": true, "reason": "What is actually visible in the inspected frame." }
  ]
}
```

This shortened example omits the remaining required judgments. Reference statuses are `matched`, `missed` or `unassessed`; candidate statuses are `supported`, `unsupported` or `unassessed`. Every ID needs exactly one row, including unassessed items. All judgments need a nonempty reason. Mark a compound candidate `atomic: false`; count its claim as supported only if all its asserted components are source-supported. Otherwise retain the whole claim as unsupported or unassessed, explaining the uncertain component.

An assessed candidate must cite its exact reviewed point frame. A matched reference may use several supported candidates at the same time and in the same category, for example separately observed beak color and open-beak shape. Each candidate can be credited to at most one reference, and duplicate mappings are rejected. Split broader predictions before adjudication if finer matching is needed; preserve the original output and record that transformation in a separate trial. `static_visual` maps to `visual`, and `on_screen_text` maps to the corresponding text category. These exact point samples do not support interval or audio claims.

## Score and interpret a trial

```sh
node scripts/benchmark.mjs score \
  --predictions benchmarks/big-buck-bunny-opening/predictions.jsonl \
  --adjudication /absolute/adjudication.json \
  --source /absolute/big_buck_bunny_1080p_30fps_30s.mp4 \
  --out /absolute/report.json
```

`--manifest` and `--references` override the default benchmark artifacts. `--source` rechecks the actual media bytes for this scoring run. Without it, the report explicitly says the local source file was not reverified; it still validates the declared source/frame hashes and exact reference/candidate artifact hashes. Review declarations are traceable assertions, not cryptographic proof that the reviewer saw the images. Invalid IDs, stale hashes, missing judgments, unsupported matches and mismatched point/category mappings exit nonzero.

| Output | Definition |
| --- | --- |
| `sampled_reference_recall` | Matched annotated reference units ÷ all annotated reference units. |
| `supported_claim_precision` | Source-supported candidate claims ÷ all submitted candidate claims. |
| `supported_atomic_claim_precision` | Source-supported atomic candidates ÷ candidates marked `atomic: true`; compound claims are excluded. |
| `unsupported_atomic_claim_rate` | Source-unsupported atomic candidates ÷ candidates marked `atomic: true`. |
| `extra_confirmed_claims` | Supported candidates not used to recover one of the annotated references. They remain in the report. |
| `non_atomic_claims` | Candidate claims the reviewer marked as containing multiple information units. |
| `assessment_coverage` | Fractions of reference/candidate judgments actually assessed; not source-time coverage. |

`counts.source_ref_count` and `counts.predictions_count` expose both main denominators. Atomic supported/unsupported/unassessed counts are retained separately. Assessment coverage also includes the fraction of compound candidates and the fraction of atomic candidates left unassessed; these are coverage/atomicity measures, not accuracy scores.

Each metric is **null** if its denominator is zero or any judgment relevant to that metric is unassessed. Counts remain visible. Reports retain missed references, unsupported claims, unassessed items and extra supported claims, with original text and reviewer explanations. They also break down counts by sample point and modality. An extra supported detail is not a false positive merely because it was absent from the partial reference set.

## Retained trial result

The [independent adjudication](../benchmarks/big-buck-bunny-opening/adjudication.json) and [machine-readable report](../benchmarks/big-buck-bunny-opening/report.json) retain the actual trial, including uncertainty and compound claims. The report was generated after rechecking the source MP4's SHA256. To replay its arithmetic, use the scoring command above with the retained adjudication path; omit `--source` for a JSON-only replay that explicitly does not reverify the local media.

| Result | Observed count or score |
| --- | --- |
| Annotated sample references recovered | 19 of 19; `sampled_reference_recall: 1` for this predefined annotation only. |
| Candidate claims | 98: 97 source-supported, 0 marked unsupported, 1 unassessed. |
| Overall candidate precision | `null`, because one candidate remains unassessed. |
| Atomic candidates | 91: 90 supported, 0 marked unsupported, 1 unassessed; atomic precision and unsupported rate remain `null`. |
| Compound candidates | 7, retained with the reviewer's atomicity rationale. |
| Additional supported claims beyond the reference mapping | 74; these are not counted as reference misses or false positives. |

The unresolved claim is `pred-00087`: a butterfly-like silhouette is visible over the title at 29 seconds, but the stated spread-wing posture cannot be confidently established from the sampled image. The entire candidate remains unassessed instead of receiving partial factual credit. The seven compound candidates are `pred-00001`, `pred-00054`, `pred-00055`, `pred-00056`, `pred-00057`, `pred-00078` and `pred-00084`.

The [derived fixtures](../benchmarks/fixtures/derived-cases.json) deliberately contain a missed reference, a wrong claim and unassessed judgments to exercise scoring. They are hand-authored tests and must never be reported as extraction quality measurements. Run the contract and CLI failure-path checks with:

```sh
node --test tests/benchmark.test.mjs
```
