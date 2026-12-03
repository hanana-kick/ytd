# YTD — YouTube to Document

유튜브 영상의 발언·사건·행동·화면·소리를 시간순 문서로 옮기는 에이전트 공용 스킬입니다. 원본에서 얻은 세부 정보와 실제 반복을 보존하고, 확보하지 못한 구간과 정보 종류를 표시합니다. 수집 기록에서 산문을 작성한 뒤, 저장된 원문 증적을 붙이고 독립 의미 검수와 통합 검증을 거쳐 전달합니다.

An agent-neutral skill for comprehensive chronological video documentation, preserved original evidence and explicit gaps. A written record does not reproduce every sensory property of watching the video.

## 설치와 실행 환경

[skills CLI](https://github.com/vercel-labs/skills)를 사용하는 경우 설치용 CLI에는 Node.js 22.20 이상이 필요합니다:

```sh
npx skills add hanana-kick/ytd --skill ytd
```

지원되는 에이전트를 고르려면 `-a codex` 등의 식별자를, 전역 설치에는 `-g`를 붙입니다. 설치 전 목록 확인은 `npx skills add hanana-kick/ytd --list`, 기존 설치 업데이트는 `npx skills update ytd`입니다.

수동 설치는 `skills/ytd/` 전체를 에이전트의 스킬 경로에 복사합니다. `SKILL.md`, `references/`, `assets/`, `scripts/`를 함께 유지해야 합니다. 설치 위치와 설치용 CLI의 요구 조건은 해당 클라이언트 문서를 따릅니다.

**YTD 실행·조립·검증에는 Node.js 18 이상이 필요합니다.** 번들 스크립트는 Node 내장 모듈만 사용하며 Python과 별도 패키지 설치가 필요하지 않습니다. 에이전트에는 파일 저장 및 요청 범위의 자막·영상·음성 접근 기능이 있어야 합니다. Ask는 해당 영상/계정에서 기능이 제공되고 지원되는 브라우저 도구로 조작할 수 있을 때 사용합니다. 스킬 설치가 이러한 접근권한이나 시청각 분석 기능을 제공하지는 않습니다.

원본을 재현할 권한과 사용자가 요청한 범위 안에서 작업합니다. 이미 제공된 권한을 반복해서 묻지 않습니다. 외부 페이지 작성·게시·내보내기는 지정된 목적지와 요청 범위를 따릅니다.

## 사용 요청

> ytd 스킬을 사용해 이 유튜브 영상을 처음부터 끝까지 요약하지 말고 한국어 글로 옮겨줘. 원문 증적을 남기고, 확인하지 못한 구간과 정보 종류를 표시해줘.

영상 URL과 함께 출력 언어, 수집 구간 설정, 최종 저장 위치를 지정할 수 있습니다. 기본값은 600초 수집 창, 120초 중첩, 60초 감사 셀입니다. 새 실행은 시스템 임시 디렉터리에 고유한 경로를 생성합니다. 프로젝트나 스킬 폴더에 `ytd-output/`을 만들지 않습니다. 재개에는 실제 절대 경로와 기존 영상·길이·트랙·언어·설정이 필요합니다.

전체 명령과 JSON 입력 예시는 [실행 절차](skills/ytd/references/run-workflow.md)에 있습니다. 아래 명령은 저장소 루트 기준이며, 설치한 스킬 디렉터리에서 실행할 때는 `skills/ytd/` 접두사를 제외합니다.

## 분량 제한 없는 전체 기록 (v0.5.1)

20분, 1시간, 5시간 영상의 글을 일정한 1,000~2,000자 분량으로 압축하는 방식은 허용하지 않습니다. 글의 분량은 실제 확보한 정보량과 내용의 밀도에 따라 결정됩니다. 고정 최대 분량뿐 아니라 기계적인 최소 글자 수, 영상 길이 대비 고정 비율, 분량을 채우기 위한 중복 설명도 설정하지 않습니다. 작은 사건과 대화, 반복, 수치, 예시, 조건, 후반부 내용까지 모두 기록합니다. 증적에만 정보를 넣어 두고 상단 글을 요약으로 끝내면 안 됩니다.

모델이나 도구의 한 번의 출력 한도는 최종 문서의 한도가 아닙니다. 작성할 입력 기록만 작게 나눠서 작성한 문단을 임시 작업 경로에 누적 저장합니다. 앞서 쓴 전체 글을 모델이 매번 다시 출력하지 않습니다. 한 작업에 모두 담기 어려우면 대상 기록 수를 줄이고 다음 작업을 이어서 수행합니다.

```sh
node skills/ytd/scripts/writing.mjs status /absolute/run
node skills/ytd/scripts/writing.mjs next /absolute/run 32
node skills/ytd/scripts/writing.mjs append /absolute/run /absolute/temporary/batch.json
```

32는 한 번에 읽고 처리할 **입력 기록 수의 기본값**입니다. 문서 길이나 작업 횟수 제한이 아니며 정보량에 맞춰 바꿀 수 있습니다. `next`와 `append`를 미작성 기록이 남아 있지 않을 때까지 반복한 후:

```sh
node skills/ytd/scripts/writing.mjs check /absolute/run
```

링크 누락을 확인하고 기존 독립 의미 검수를 진행합니다. 모든 ID가 한 문단에 연결되어 있더라도 상세 정보가 누락된 요약이면 의미 검수에서 실패해야 합니다. 통합 보고서에 실제 산문 글자 수·문단 수·기록 연결/미작성 수를 표시하되, 글자 수 자체를 성공 기준으로 삼지 않습니다.

실행 전체의 실제 제한으로 작성/검수를 더 진행할 수 없으면 미완성 초안, 완료한 부분과 남은 기록 및 재개할 수 있는 임시 경로를 남깁니다. 작성 중단을 영상 요약이나 정상적인 원본 수집 `partial` 판정으로 대체하지 않습니다. 최종 채팅 답변은 짧을 수 있지만 전달하는 파일은 전체 글 기록과 증적이어야 합니다.

## 처리 순서

| 순서 | 에이전트와 도구의 작업 |
| --- | --- |
| 1. 실행 초기화 | `run.mjs init INPUT.json`으로 고유 임시 경로, 전체 기본 창, 일곱 정보 범주의 비중첩 감사 셀을 만듭니다. 원본 메타데이터와 선택 트랙을 고정합니다. |
| 2. 원본 수집과 Ask | `import-captions`로 원문 트랙을 보존하고 영상·음성을 직접 확인합니다. 기본 창마다 통합 Ask 질문을 한 번 예약·제출·기록합니다. 사용량 제한이면 남은 Ask를 즉시 중지하고 다른 수집을 계속합니다. |
| 3. 확인과 병합 | 각 후보를 필요한 원본 근거와 대조하고, Ask가 언급하지 않은 구간도 확인합니다. `chunks/` 입력과 모든 병합 처분을 남기며 같은 발생만 합칩니다. |
| 4. 산문 작성 | `writing.mjs next`로 다음 기록을 선택하고, 자연스러운 실제 장면별 산문을 작성하여 `append`로 누적 저장합니다. 미작성 기록이 없을 때까지 반복합니다. 세부 정보·반복·불확실성과 해당 위치의 누락 안내를 보존합니다. |
| 5. 독립 의미 검수 | `writing.mjs check`로 기록 연결을 확인한 뒤 `review.mjs prepare`로 전체 비교 작업을 만듭니다. 독립 검토자가 실제 원문과 작은 작업 묶음별로 비교해 요약·세부 정보 누락을 실패 처리하고 전체 판정을 `apply`합니다. |
| 6. 조립과 통합 검증 | `finalize-run.mjs`가 현재 원문·산문·검토에서 문서를 조립하고 실제 산출물을 검사합니다. `validate-run.mjs`로 저장된 결과를 다시 확인합니다. |
| 7. 전달 | 두 최종 명령이 `ok: true`일 때 `document.md`, 검증 보고서와 필요한 증적을 전달합니다. 저장 목적지를 지정했다면 상대 링크가 유지되도록 함께 내보냅니다. |

Ask 예약은 실제 전송을 뜻하지 않습니다. 중단 후에는 `status`로 미정 예약을 찾고 UI에서 실제 전송 여부를 확인한 다음 `ask-finish`로 정리합니다. 같은 범위·정보 종류의 제출은 최대 두 번이고, 기본 제출 외 추가 요청은 실행 전체에서 기본 두 번으로 제한됩니다. 사용량 제한 후 재시도·초기화 대기·계정 전환을 하지 않습니다. [Ask 절차](skills/ytd/references/ask-protocol.md)와 [재개 명령](skills/ytd/references/run-workflow.md#reserve-and-reconcile-ask)을 참고하십시오.

## 필수 산출물 서식

[서식 규약](skills/ytd/references/document-format.md)과 [템플릿](skills/ytd/assets/document-template.md)에 따라 조립합니다. 본문 제목은 문서 밖의 페이지/파일 이름으로 관리하고 Markdown 안에는 H1을 넣지 않습니다.

```markdown
> **원본 영상:** 원본 제목·URL·채널·게시일·길이

> **완료 판정:** `partial` (실제 수집 범위와 제한 사유)

## 글 기록

### 실제 사건·장면·대화의 제목

확보한 정보를 시간순으로 연결한 산문.

## 증적

### 원본 메타데이터와 설명

### 질문하기(Ask) 상태 기록

### 직접 관찰·시청각 증적 및 검증 결과

### 원문 자막 (시각·원문 전체 N건)
```

위 코드는 제목 계층만 보여 줍니다. 실제 문서에는 원본 설명, 제출한 질문과 전체 응답, 원문 관찰 로그와 미디어 링크, 정확한 자막 시각·ID·원문·건수가 포함됩니다. 자막은 겹치지 않는 10분 구간으로 마지막에 배치합니다. 원문에 실제로 반복된 내용은 보존하고, 없는 응답이나 증적은 만들지 않습니다.

글 기록은 시간 창별 로그나 주요 내용 목록이 아닌 장면별 산문으로 작성합니다. 증적에만 있는 정보는 본문 보존으로 세지 않습니다. 구조 라벨은 한국어로 고정하며 산문은 요청 언어를 사용합니다. 렌더러는 문단 감사 표식과 `document-map.jsonl`을 실제 텍스트에서 생성합니다.

## 완료 판정과 검증

```sh
node skills/ytd/scripts/writing.mjs check /absolute/run
node skills/ytd/scripts/review.mjs prepare /absolute/run
```

독립 검토자가 원문과 각 비교 대상을 확인해 실제 판정 파일을 작성한 뒤 실행합니다:

```sh
node skills/ytd/scripts/review.mjs apply /absolute/run /absolute/review-decisions.jsonl
node skills/ytd/scripts/review.mjs check /absolute/run
node skills/ytd/scripts/finalize-run.mjs /absolute/run
node skills/ytd/scripts/validate-run.mjs /absolute/run
```

최종 두 명령 모두 `ok: true`와 종료 코드 0이어야 전달할 수 있습니다. 원문·기록·매핑·문장·장면 순서가 바뀌면 관련 검토 판정은 무효가 됩니다. 미작성·실패·검토 불가·오래된 판정은 최종 문서 전달을 막습니다. 의미 주장이 없는 빈 차단 실행은 `semantic_review: not_applicable`로 처리합니다. 검토 도구는 자동으로 통과 판정을 만들지 않습니다.

| 판정 | 의미 |
| --- | --- |
| `verified-within-scope` | 요청한 원본 범위와 정보 종류를 실제 근거로 확인하고, 알려진 미해결 누락 없이 보존·의미 검수·통합 검증을 통과했습니다. 관찰 단위와 한계를 함께 밝힙니다. |
| `partial` | 수집한 정보의 보존 검수는 통과했지만 원본 범위·정보 종류가 미확보, 표본 관찰 또는 미해결 상태입니다. 전체 영상 요청에서 자막만 있는 경우도 해당합니다. |
| `blocked` | 의미 있는 수집을 막는 구체적인 접근·범위·기능 제한이 있습니다. 확보한 자료와 실제 차단 사유를 남깁니다. |

상태 문자열만으로 전달 여부를 판단하지 않습니다. 실패 결과도 `partial`/`blocked`일 수 있으며, 이때 `ok: false`인 문서는 미완성 초안입니다. 이전 문서가 남아 있어도 현재 검증이 실패했으면 최신 결과로 전달하지 않습니다.

통합 검증은 실제 파일·경로·참조·원문·문단 매핑·검토 판정의 유효성을 확인합니다. 사람이거나 AI인 검토자의 선언과 해시가 원본의 사실성을 자동으로 입증하지는 않습니다. 전체 원본 재현율은 독립된 기준 자료 없이는 `source_recall: unknown`입니다. 자세한 [의미 검수 절차](skills/ytd/references/semantic-review.md)와 [완료 기준](skills/ytd/references/validation.md)을 참고하십시오.

`render-document.mjs`, `check-document.mjs`, `check-timeline.mjs`, `audit.mjs`는 중간 조립과 부분 진단에 사용할 수 있습니다. 이 명령 하나의 성공이나 수동 점검은 필수 통합 검증을 대체하지 않습니다.

## 보존하는 실행 파일

| 파일 | 역할 |
| --- | --- |
| `metadata.json`, `plan.json`, `coverage.jsonl`, `ask-attempts.jsonl` | 원본·설정·수집 범위와 실제 Ask 제출/중단 상태 |
| `captions.jsonl`, `evidence.jsonl`, `evidence/` | 원문 자막, 증적 색인, 실제 원본 자료와 질문/응답 |
| `chunks/`, `timeline.jsonl`, `merge-map.jsonl` | 병합 전 입력, 정규화 기록, 모든 입력의 보존·병합·수정 처분 |
| `narrative.json`, `document-map.jsonl` | 정확한 산문 입력과 생성된 문단 연결·해시 |
| `review-queue.json`, `semantic-review.jsonl` | 독립 비교 대상과 해당 원문/문장에 결합된 판정 |
| `document.md`, `unverified.md`, `validation.json`, `validation.md` | 최종 기록, 미확인·반증 장부, 통합 검증 결과 |

새 실행의 메타데이터·계획·산문·검토 계약은 `0.5.0`입니다. 타임라인과 증적의 공개 스키마는 추가 필드를 반영한 `0.3.0`을 유지합니다. 구형 실행은 원본을 보존한 채 명시적으로 이관하고, 과거 `directly_verified` 값을 근거 없이 승계하지 않습니다. `audit-v0.2.mjs`는 보존된 v0.2 형식의 진단용입니다.

임시 파일은 운영체제 정리로 사라질 수 있습니다. 지속 보존을 요청한 경우 문서와 연결된 증적을 최종 목적지로 함께 내보냅니다. 전달·검증·재개에 필요한 파일은 자동 삭제하지 않습니다.

## 실제 영상 벤치마크

[Big Buck Bunny 표본 프레임 벤치마크](docs/benchmark.md)는 실제 영상에서 추출한 여섯 프레임, 19개 사전 주석 정보 단위, 독립 추출 에이전트의 98개 후보와 별도 AI 검토 판정을 보존합니다. 유지된 시험에서는 주석 19개가 회수되었고, 후보 97개는 지원됨, 0개는 지원되지 않음, 1개는 미평가로 남았습니다. 복합 후보 7개도 원문과 함께 남겼습니다. 미평가 후보가 있어 전체 후보 정밀도와 원자적 후보 정밀도는 `null`입니다.

이 결과의 범위는 해당 표본과 부분 주석입니다. AI 주석과 AI 검토에는 공통 오류가 남을 수 있으며, 전체 영상·연속 동작·음성·Ask·최종 산문 보존이나 변경 전후 정확도 향상은 측정하지 않았습니다. 소스 해시, 실제 후보, 미평가 이유, 재실행 명령은 [벤치마크 보고](docs/benchmark.md#retained-trial-result)에 있습니다. 이전 Ask 탐색의 범위와 제한은 [Ask 기록](docs/ask-pilot.md)에 보존했습니다.

## 개발 검증

```sh
node scripts/validate-package.mjs
node --test tests/*.test.mjs
node skills/ytd/scripts/audit.test.mjs
```

패키지 검사는 frontmatter, 버전, 설치 번들 내부 링크와 JavaScript 구문을 확인합니다. 테스트는 실행 상태·증적·서식·매핑·검토 무효화·벤치마크 계산 및 오류 경로를 검사하며, 전체 영상의 추출 정확도를 대신 측정하지 않습니다. 벤치마크용 프레임 추출에만 선택적으로 FFmpeg/FFprobe를 사용합니다.

[변경 이력](CHANGELOG.md) · [스킬 지침](skills/ytd/SKILL.md) · [Agent Skills 사양](https://agentskills.io/specification) · [MIT 라이선스](LICENSE)

MIT는 스킬 코드와 지침에 적용되며 원본 영상이나 제3자 콘텐츠의 재현 권리를 부여하지 않습니다.
