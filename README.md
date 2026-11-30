# YTD — YouTube to Document

An agent-neutral skill for reconstructing a YouTube video as a chronological written document rather than a summary. It preserves the information recoverable from captions, metadata, and time-bounded audiovisual observations, subject to content rights and available evidence.

## Install

```sh
npx skills add hanana-kick/ytd --skill ytd
```

Global install: `npx skills add hanana-kick/ytd --skill ytd -g`. Target an agent with `-a codex`, `-a claude-code`, or another supported agent identifier. To list the skill without installing: `npx skills add hanana-kick/ytd --list`.

Use in an agent by asking: “Use ytd to convert this YouTube video into a complete chronological document: <URL>.” Optional settings: chunk duration, overlap, output language and destination.

## Requirements

- An Agent Skills-compatible client with filesystem access for checkpoints and output.
- Browser interaction with the YouTube watch page, including captions and the Ask feature when available. Alternatively, use an authorized audiovisual source and a suitable video/audio analysis tool, if the user approves.
- Permission to reproduce or transform the source into a complete written substitute (e.g. your own video, a license permitting such conversion, or public-domain content).

Installation does not provide browser capabilities, a YouTube account, Ask access, or an audiovisual model. Ask answers may omit or misstate visual information and timestamps. The skill never claims complete extraction without independent evidence. It does not bypass access controls or call undocumented internal endpoints.

## Accuracy-first workflow (v0.2.0)

Keep 10-minute context windows with 2-minute overlap. Use 60-second coverage cells and local 30-second visual questions (5-second overlap) when useful. Discover candidate events using Ask, but verify every atomic fact against the proper independent source: captions, visible frame, video sequence, audio or metadata. Ask-only answers are not verified observations, and a timestamp link is not proof of the attached description. Independently inspect source ranges to detect missing information, not just Ask-proposed times.

If the environment only supports Ask and captions, produce a clearly labeled partial result. Keep unsupported or contradicted candidates in a separate ledger rather than factual prose. Optional dependency-free Node.js structural checks are available; the skill itself still does not require a runtime or dedicated server.

```sh
node skills/ytd/scripts/audit.mjs ytd-output/<video-id>
node skills/ytd/scripts/audit.test.mjs
```

These checks validate the structure, provenance and admission gate; they do not independently prove the content of pixels or audio.

## Process

1. Collect metadata, caption segments, source duration and tool capabilities.
2. Divide the original timeline into overlapping windows (default 600 seconds, overlap 120 seconds).
3. Collect observations and dialogue for every window; keep raw evidence and checkpoint progress.
4. Merge overlaps without discarding genuinely repeated events, and verify conflicts and coverage.
5. Write the chronological document and validate every supported observation against it.

Outputs: `metadata.json`, `plan.json`, `captions.jsonl`, `evidence/`, `chunks/`, `timeline.jsonl`, `coverage.jsonl`, `merge-map.jsonl`, `document-map.jsonl`, `unverified.md`, `document.md`, `validation.md` in a chosen working directory. Unavailable information is marked explicitly. No summaries substitute for unprocessed ranges.

## 한국어

영상의 제목·게시일·채널명·설명·자막을 수집하고, 10분 단위(2분 중첩)로 영상의 상황·발언·행동·화면·소리를 기록합니다. 전체 타임라인을 복원한 후 정보를 생략하지 않는 문서로 변환합니다. 사용 가능한 브라우저/영상 분석 도구는 에이전트마다 다릅니다. 질문하기 답변을 사실 후보로 분리하고, 독립적인 화면·영상 시퀀스·음성·자막 근거로 개별 사실을 검증합니다. 원본을 직접 검사하지 못한 정보는 별도 기록하고, 확인하지 못한 정보와 누락 가능성을 명시하며, 전체 재현은 해당 영상에 대한 변환 권한이 있는 경우에만 수행합니다.

사용 예: `ytd 스킬을 사용해 https://www.youtube.com/watch?v=... 영상을 요약하지 말고 시간순으로 글로 옮겨줘.`

## Specification

[Agent Skills](https://agentskills.io/specification) · [skills CLI](https://github.com/vercel-labs/skills)

MIT license. This license covers the skill, not source videos or generated reproductions of third-party content.
