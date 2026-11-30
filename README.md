# YTD — YouTube to Document

유튜브 영상의 발언·사건·행동·화면·소리를 시간순 문서로 옮기는 에이전트 공용 스킬입니다. 목표는 원본에서 얻을 수 있는 정보를 빠짐없이 보존하는 것입니다. **요약, 주요 장면 선정, 질문하기 답변의 단순 재서술로 완료하지 않습니다.**

An agent-neutral skill for comprehensive chronological video documentation. It preserves recoverable information, original evidence, genuine repetitions and explicit gaps. It does not promise literal sensory equivalence to watching the video.

## 설치 및 사용

[skills CLI](https://github.com/vercel-labs/skills)를 사용할 경우 Node.js 22.20 이상이 필요합니다.

```sh
npx skills add hanana-kick/ytd --skill ytd
```

특정 에이전트에 설치하려면 `-a codex`, `-a claude-code` 등 지원되는 식별자를 붙입니다. 여러 프로젝트에서 사용하려면 `-g`를 붙입니다. 설치 전에 목록만 확인하려면:

```sh
npx skills add hanana-kick/ytd --list
```

이미 설치한 스킬 업데이트:

```sh
npx skills update ytd
```

수동 설치 시에는 `skills/ytd/` 폴더 전체를 사용하는 에이전트의 스킬 경로에 복사합니다. `SKILL.md`뿐 아니라 `references/`, `assets/`, `scripts/`도 함께 필요합니다. 에이전트별 스킬 경로와 지원 기능은 해당 클라이언트 문서를 따릅니다.

사용 요청 예:

> ytd 스킬을 사용해 https://www.youtube.com/watch?v=... 영상을 처음부터 끝까지 요약하지 말고 한국어로 글로 옮겨줘. 확인하지 못한 구간과 정보 종류도 표시해줘.

청크 길이, 중첩 길이, 출력 언어, 저장 위치를 지정할 수 있습니다. 기존 작업이 있으면 영상·트랙·설정·스키마가 일치하는 체크포인트에서 재개합니다.

## v0.3.0 변경점

| 항목 | 동작 |
| --- | --- |
| 기존 검증 기능 통합 | v0.2의 비중첩 감사 셀, 문서 매핑 검사, 주장 종류별 검증을 유지합니다. 기존 형식용 감사 도구도 함께 제공합니다. |
| 출처와 확인 상태 분리 | `origin`과 `verification_status`를 별도 기록. Ask에서 얻은 내용을 원본으로 확인해도 최초 출처를 보존합니다. |
| 원본 근거 연결 | `evidence.jsonl`과 `verification_evidence_ids`로 어떤 자막·프레임·영상·음성 구간을 확인했는지 추적합니다. |
| 시간 근거 구분 | Ask 링크는 제안된 위치입니다. 실제 관찰 시간, 추정 시간, 요청 범위만 아는 경우를 구분합니다. |
| 질문 입력 확인 | 전송 전후 입력을 읽어 원문과 비교합니다. 손상된 입력의 답변은 진단 기록에 남기고 사실 추출에서 제외합니다. |
| 구간 세분화 | 맥락 수집은 10분/2분 중첩. 미해결 구간은 1분/12초, 30초/6초 중첩으로 좁힙니다. 검증된 최적값이 아닌 초기 설정입니다. |
| 누락과 재시도 관리 | 같은 구간·정보 종류의 Ask 제출은 최대 2회. 해당 정보에 접근할 수 없다는 유효한 응답이 반복되면 다른 근거 경로로 진행하거나 누락을 기록합니다. |
| 정보 보존 추적 | 수집 기록 → 병합 기록 → 문서 위치를 연결합니다. 같은 사건의 중복만 합치고 실제 반복은 유지합니다. |
| 완료 판정 | 질문 횟수·답변 수신·프레임 샘플 수를 전체 관찰로 취급하지 않습니다. 자막만 있거나 시청각 구간이 빠지면 전체 영상 요청은 `partial`입니다. |

이전 탐색 검증의 한계와 변경 근거는 [Ask 검증 기록](docs/ask-pilot.md)에 있습니다. 이번 변경 자체가 실제 영상 추출 정확도 향상을 입증하는 것은 아닙니다.

## 필요한 기능

에이전트에는 파일 저장 기능과, 작업에 필요한 원본 자막·영상·음성 접근 및 분석 기능이 있어야 합니다. Ask를 사용할 경우 해당 영상에서 기능이 제공되고, 지원되는 브라우저 조작 도구로 접근할 수 있어야 합니다. 설치만으로 계정, Ask 접근권한 또는 시청각 분석 도구가 생기지는 않습니다.

원본을 전체 문서로 변환할 권한과 요청 범위 안에서 작업합니다. 이미 제공된 권한은 반복해서 묻지 않습니다. 접근 제어를 우회하거나 문서화되지 않은 내부 엔드포인트를 사용하지 않습니다.

Ask는 확인할 후보를 찾는 보조 수단입니다. 정지 화면으로 동작이나 소리를 확인할 수 없으며, 자막은 실제 발화·화자와 다를 수 있습니다. 필요한 근거가 없으면 해당 구간을 표시하고 얻을 수 있는 정보부터 보존합니다.

## 처리 순서와 출력

1. 메타데이터·원문 자막·도구 접근 범위를 기록하고 전체 시간 구간을 계획합니다.
2. 구간과 정보 종류별로 수집하며, 실제 전송 질문·응답·원본 근거를 저장합니다.
3. 후보 내용을 원본과 대조하고, 후보에 나오지 않은 구간도 직접 확인해 누락을 찾습니다.
4. 겹치는 구간의 동일한 사건만 병합하고 충돌·미확인·누락 기록을 유지합니다.
5. 시간순 문서를 분할 작성하고 수집 정보가 실제 문장에 보존됐는지 대조합니다.

| 파일 | 용도 |
| --- | --- |
| `metadata.json`, `plan.json`, `coverage.jsonl` | 영상·트랙·도구 상태, 중첩 수집 구간, 비중첩 감사 셀, 질문 상태와 관찰 상태 |
| `captions.jsonl` | 원문 자막과 안정적인 구간 ID |
| `evidence.jsonl`, `evidence/` | 근거 색인과 실제 수집한 원본 자료 |
| `chunks/`, `timeline.jsonl` | 구간별 기록과 병합된 시간순 기록 |
| `merge-map.jsonl`, `document-map.jsonl` | 중복·수정 이력과 문서 반영 위치 |
| `document.md`, `unverified.md`, `validation.md` | 본문, 미확인·반증 정보 장부, 누락 범위와 검증 결과 |

## 구조 검증

선택 도구는 **Node.js 18 이상**, 외부 의존성 없이 실행합니다. 위 설치용 CLI의 요구 버전과 별개입니다. Python은 사용하지 않습니다.

저장소 루트에서 전체 산출물의 구조와 참조 관계를 확인합니다:

```sh
node skills/ytd/scripts/audit.mjs /absolute/run
```

타임라인과 근거 레지스트리만 먼저 확인할 수도 있습니다:

```sh
node skills/ytd/scripts/check-timeline.mjs /absolute/run/timeline.jsonl /absolute/run/evidence.jsonl
```

전체 감사는 영상 ID·길이, 근거·시간 관계, 문서 매핑, 자막 보존, 7개 범주의 감사 셀을 검사합니다. 두 파일 검증기는 필드, 시간 관계, ID 참조, 근거 종류를 검사합니다. Ask 답변만으로 검증 완료를 표시하거나 프레임으로 동작을 확인한 기록은 오류로 처리합니다. **미디어·근거 파일 내용·최종 문서를 읽지는 않습니다.** 구조 검사를 통과한 부분 기록도 종료 코드 0을 반환할 수 있으며, 결과에는 항상 `structural_only: true`, `source_recall: "unknown"`이 표시됩니다. Node.js가 없는 에이전트는 같은 기준을 수동으로 적용합니다.

## v0.1 / v0.2 기록을 이어 쓸 때

v0.3 스키마는 v0.1의 단일 `status`, v0.2의 `status`와 중첩 `verification` 형식과 호환되지 않습니다. 원본 실행 폴더를 보존하고 새 실행 폴더에서 명시적으로 이관합니다.

- 과거 `directly_verified` 값을 자동 승계하지 않습니다. 적용 가능한 원본 근거를 연결하고 다시 확인해야 합니다.
- `origin`, `verification_status`, `verification_evidence_ids`, `temporal_basis`와 필요한 `assertion_kind`를 채우고 두 JSONL에 `schema_version: "0.3.0"`을 지정합니다.
- 구형 `frame`/`sequence`/`audio` 근거를 새 레지스트리에 등록할 때 실제 관찰 시각·범위를 대조하고, 전체 감사에 사용할 각 근거의 `video_id`를 명시합니다.
- 근거가 부족하면 `unverified`로 유지합니다. 시간을 모르면 사건 시작·끝을 `null`로 두고 요청 범위만 보존합니다.
- 같은 영상이라도 길이·자막 트랙·설정이 달라졌다면 재수집 범위를 결정한 뒤 재개합니다.

v0.2 형식을 그대로 검사하려면 `node skills/ytd/scripts/audit-v0.2.mjs /absolute/old-run`을 사용합니다. [기존 스키마](skills/ytd/assets/timeline.v0.2.schema.json)도 보존했습니다. 이는 새 형식으로 변환하거나 과거 판단을 재확인하는 명령이 아닙니다.

## 개발 검증

```sh
node scripts/validate-package.mjs
node --test tests/*.test.mjs
node skills/ytd/scripts/audit.test.mjs
```

첫 명령은 이 저장소의 단순 frontmatter 형식, 버전, 로컬 파일 링크와 JavaScript 구문을 검사합니다. 두 번째 명령은 새 근거·시간·문서·범위 규칙과 CLI 오류 동작을 합성 데이터로 검사합니다. 세 번째 명령은 보존한 v0.2 감사 도구를 검사합니다. 실제 영상에서의 추출 재현율을 측정하는 테스트는 아닙니다.

[Agent Skills 사양](https://agentskills.io/specification) · [스킬 지침](skills/ytd/SKILL.md) · [MIT 라이선스](LICENSE)

MIT는 스킬 코드와 지침에 적용됩니다. 원본 영상이나 제3자 콘텐츠의 재현 권리를 부여하지 않습니다.
