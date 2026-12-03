# Mandatory archive document format

This contract is the normative format, not an illustrative style guide. It abstracts a real archive-page layout without including any source page content, account details, or database-specific properties. Apply the exact Markdown body shape to every YTD run, including partial or blocked runs. The page title is external to the body (for example a Notion page title); no H1 in `document.md`. Do not edit, create or publish a Notion page unless the user requests that action.

Contents: [opening blocks](#1-opening-blocks-must), [written record](#2-written-record-must), [evidence](#3-evidence-must), [required validation](#4-required-validation).

## 1. Opening blocks (MUST)

Exactly two standalone blockquotes, separated by a blank line, in this order:

```markdown
> **원본 영상:** [원본 영상 제목](https://www.youtube.com/watch?v=VIDEO_ID) (`VIDEO_ID`) · 채널: CHANNEL · 게시일: YYYY-MM-DD · 길이: DURATION

> **완료 판정:** `partial` (실제 수집한 자료, 수집 범위, Ask 수행 여부, 직접 관찰 가능 여부 및 제한 사유)
```

Replace every placeholder with actual data. Use canonical watch URL for the first link and preserve the originally supplied URL separately in evidence. Unknown source metadata is explicitly `미확인`; never guess. Human-readable duration in the first quote; source clock in the metadata section. Status is exactly one of `verified-within-scope`, `partial`, `blocked`, with a concise actual reason in parentheses. Distinguish a source limitation from format validation; do not label a failed format draft as completed. Do not insert any title, list, callout, divider, or other introduction before/between these blocks and the narrative H2.

## 2. Written record (MUST)

The only narrative H2 is exactly `## 글 기록`. Under it, each scene has an H3 title (`### 사건·장면·대화의 실제 내용`) followed by one or more connected prose paragraphs. Headings describe actual events/topics; no leading time range, chunk number, generic summary headings or arbitrary fixed number of sections. Write from beginning to end; group by actual scene/topic change, never by collection-window boundaries. Use natural narrative Korean (`~한다`, `~했다`) when Korean is requested. Other requested prose languages may vary, but fixed structural labels remain Korean.

Use natural dialogue within prose with quotation marks and source-supported attribution; long source passages may be standalone blockquotes. Use restrained bold for important factual details/terms and inline code for literal labels/notation. Include meaningful timestamps within prose only where they clarify timing. No bullet/numbered lists, event tables, caption/Ask logs, JSONL, or one-caption-per-paragraph formatting in this part. Actual source code may be quoted as a fenced block only when needed to preserve source content; it is not an extraction log. Use natural paragraphs rather than an artificial paragraph count or length. The fixed heading hierarchy is a layout requirement, not a fixed content size. Do not impose a character/word/token/page target on the whole record or on scenes; process additional paragraphs in saved incremental work sets until all collected supported information has been represented. Never replace unwritten portions with a summary, or treat the source-evidence appendix as a substitute for them.

Every supported information unit must be represented in the prose, not only in the appendix. No fictitious transitions, emotions, causal relations, speaker identity, or visuals inferred from insufficient evidence. Attribute uncertain caption wording, distinguish reported events from observed events, and mark unavailable information at relevant chronological locations. For a blocked run with no recoverable content, include a single H3 `기록 불가` and prose stating the actual blocker, not invented narrative.

Author scene titles and paragraphs in `narrative.json` as specified in [writing](writing.md). The renderer surrounds each supplied paragraph with paired `<!-- ytd:paragraph ID -->` and `<!-- /ytd:paragraph ID -->` comments and derives its mapping. These invisible markers do not add visible headings. Preserve them in the generated Markdown; do not author extra markers or modify generated mappings.

## 3. Evidence (MUST)

After the last narrative paragraph, write exactly `## 증적`. No horizontal rule is required or permitted between the H2 sections. The following four H3 headings, in this exact order, are the complete evidence hierarchy. Do not add a fifth H3, rename any heading, place a conclusion after captions, or move evidence into the prose. H4 is used only for the subrecords specified below.

### A. `### 원본 메타데이터와 설명`

The first eight items MUST be Markdown bullets in the following exact order, using bold field labels and actual source values:

```markdown
- **Video ID:** `VIDEO_ID`
- **Canonical URL:** [https://www.youtube.com/watch?v=VIDEO_ID](https://www.youtube.com/watch?v=VIDEO_ID)
- **Source URL:** [ORIGINAL_URL](https://www.youtube.com/watch?v=VIDEO_ID)
- **Title:** ORIGINAL_TITLE
- **Channel:** ORIGINAL_CHANNEL
- **Upload Date:** YYYYMMDD
- **Duration:** `17,474s` (`04:51:14`)
- **Caption Track:** `TRACK_ID` (언어 및 자동 생성/수동 정보, 총 `N`개 구간)
```

The source URL link text and actual destination must both be the real originally supplied URL; the example shows a canonical input. Format all counts with thousands separators. Duration clock is HH:MM:SS; when the actual duration has millisecond precision, append .mmm only as needed. Use explicit unknown values for missing fields; for no acquired captions show total zero and the track limitation.

When a retained `caption_track` proof exists, append its actual artifact link to the Caption Track item. Keep the full normalized track file as a sidecar; do not dump its JSON again as an audiovisual observation. Each cue's original text appears once in the final caption bins.

Immediately after the eight fields, include one fenced `txt` block containing the original video description, verbatim in its original language. If the description was confirmed absent or unavailable, instead write one plain line beginning `원본 설명 없음:` or `원본 설명 미확보:` with the actual reason. Do not fabricate text inside the raw block.

### B. `### 질문하기(Ask) 상태 기록`

Exactly these three initial bullets:

```markdown
- **총 기본 청크 수:** N개 (600초 윈도우, 120초 중첩)
- **실제 제출 / 유효 응답:** A개 / B개
- **미수행 사유:** 해당 없음 또는 구체적인 접근 제한·사용량 제한·해당 구간
```

Use actual settings/counts. A counts all actual submitted interactions including invalid input, refusals and errors; B counts input-verified response/truncated records usable as candidate evidence, not independent verification. Store unsent access/quota skips in the reason, not as fabricated submitted interactions or Ask-response registry rows.

If A is nonzero, append one H4 per actual submitted Ask interaction, in evidence registry/submission order, using the exact pattern:

````markdown
#### 질문하기 `00:00:00–00:10:00` (ask-00001)

**상태:** `response` · 세션: SESSION · 입력 검증: 성공

**실제 제출 질문:**

```txt
EXACT_SUBMITTED_PROMPT
```

**응답 원문:**

```txt
EXACT_CAPTURED_REPLY
```
````

Use actual scope, evidence ID, status, session and input verification. If corrupt submitted input leaves actual scope unknown, use `#### 질문하기 \`범위 미확인\` (ask-00001)` and failed input verification; preserve the intended range separately in the registry/artifact. A verified input cannot have null actual scope. Preserve returned links/locators in the raw reply or lossless text export. If an `error` or `no_access` produced no reply, replace the reply block with `응답 미확보: REASON`. A captured refusal remains verbatim. Do not use H4 interactions when no requests were sent. An explicit quota limit stops all further Ask calls but does not stop writing.

### C. `### 직접 관찰·시청각 증적 및 검증 결과`

Exactly these four initial bullets, with actual statuses and ranges:

```markdown
- **직접 영상/음성 관찰:** `unavailable` (실제 확보 범위 및 관찰 방법)
- **미확인 범주:** `00:00:00–00:10:00` (미확인 구간·정보 범주)
- **주요 미확인 항목:** 구체적인 누락·불확실·충돌 항목
- **구조 판정:** passed (서식: passed, structural_only: true, source_recall: unknown)
```

Do not use `unavailable` or `partial` mechanically when the actual situation differs. Show actual missing scopes; use `없음` only when supported by the relevant review. Include format-gate status and source-recall status separately in the structure/validation detail; do not equate them. Where direct source observations exist, append H4 records with actual times, evidence IDs, original observation text/transcription, and actual preserved frame/video/audio links. Keep observations distinct from inferences and model replies. Preserve original raw logs (fenced `txt` where textual) and link the actual sidecar files; unresolved/contradicted details and validation may use H4 subsections under this same H3 when needed. Do not add a separate normalized-timeline H3: `timeline.jsonl`, `merge-map.jsonl` and `document-map.jsonl` remain sidecars. Maintain their accounting and include references here when useful. Do not introduce false evidence or links to nonexistent files.

### D. `### 원문 자막 (시각·원문 전체 N건)`

N is the actual number of original caption records in `captions.jsonl`, comma-formatted. This MUST be the final H3 and the final document content. It is separate from overlapping analysis windows: partition the whole duration into disjoint, absolute, 600,000-ms bins starting at 0. A source caption belongs to the bin containing its original start time. A segment crossing a boundary is included only once without clipping. Use half-open intervals; the last bin ends at actual duration. Sort by original start time, retaining original source order for ties.

For each bin use H4 `#### 원문 자막 \`HH:MM:SS–HH:MM:SS\` (N건)` (literal inline-code range, en dash, actual bin count). Use .mmm only if actual final duration needs it. Then exactly one `txt` fenced block with one source caption per row:

````markdown
#### 원문 자막 `00:00:00–00:10:00` (2건)

```txt
[00:00:01] (cap-00001) 原文A
[00:09:59] (cap-00002) 原文B
```

#### 원문 자막 `00:10:00–00:10:20` (1건)

```txt
[00:10:00] (cap-00003) 原文B
```
````

Rows use original start times displayed in HH:MM:SS (floor to seconds for presentation; preserve exact milliseconds in sidecars). Use stable caption IDs (`cap-00001`, `cap-00002`, ... for newly acquired records; preserve existing stable IDs on legacy runs). Original wording/language MUST be preserved; do not translate, correct, trim, summarize or deduplicate text at distinct times. For multiline caption text, preserve each embedded line break with two-space-indented continuation lines inside the same record. Compare after normalizing line endings only; the raw sidecar retains original text. Use a fence longer than any internal fence, so source text cannot escape the code block.

Every bin in a nonempty caption run must appear, even a zero-count bin, which uses the heading with `(0건)` followed by one line `해당 구간 수집 자막 없음: REASON` instead of an invented caption. Distinguish inaccessible data from a checked track with no cue. If no captions were acquired at all, use the final H3 with `0건` and a single line `원문 자막 미확보: REASON` or `원문 자막 없음: REASON`; do not create empty bin lists or fake rows. If duration cannot be established, record that blocker rather than inventing bin boundaries.

No prose, summaries, other sections, or links after the last caption block.

## 4. Required validation

Use the [template](../assets/document-template.md) to understand the required layout, then assemble from actual inputs with the [run workflow](run-workflow.md). Node.js 18+ and the integrated `finalize-run.mjs` / `validate-run.mjs` gate are mandatory for delivery. It includes the format checker, original-artifact comparisons, actual document mappings and current [semantic decisions](semantic-review.md). Manual format review and standalone rendering do not substitute for that gate.

Use `node scripts/check-document.mjs /absolute/run` for focused format diagnosis. It reads the actual Markdown, metadata, captions and evidence registry; exit 0 means those format/text checks passed, 1 means a format violation and 2 means unreadable/malformed input. A passing format result does not establish semantic fidelity, original-media truth or complete source coverage. Keep `document_format`, semantic review and source status separate in [validation](validation.md).

Repair format-invalid drafts before delivery. For an authorized Notion publication, validate the Markdown before writing and verify the resulting native quote/heading/paragraph/bold/code blocks afterward. Do not create database-specific properties or copy an existing page's actual content as a generic template.
