# Normative narrative style

The deliverable is a written record of what happened in the video, not a report about analysing a video. All recovered details remain in the narrative when supported; the original evidence and the collection/verification process belong in the separate evidence section. The examples below are synthetic, not copied from a user's archive. Follow these rules in any requested language; the Korean examples illustrate the default Korean output.

## Subject, language and attribution

- Make the participants, actual events, actions, dialogue and circumstances the grammatical subjects. Describe the actual interaction in chronological prose. Do not narrate the extraction process ("자막에 남는다", "분석 결과", "프레임 판독에서는", "모델이 확인했다") as the default voice.
- Translate speech naturally and faithfully into the requested language. Use dialogue inside prose where its wording matters, or indirect speech preserving the full meaning. Do not routinely print source-language fragments followed by parenthesized translations. Preserve the original language in the appendix, and include it in prose only when needed for a name, literal label, wordplay, ambiguous translation or source-specific wording. Do not delete details or real repetitions to make prose smoother.
- Use names and speaker attribution only where established by applicable evidence. A caption-only run does not establish an audible utterance or named speaker. Preserve the actual epistemic limit in the opening status and at relevant scene-level/local qualifications. For uncertain caption meaning, phrase the claim as such once where applicable; repeat only when ambiguity or attribution materially changes. Do not transform an unverified caption into a confirmed action, sound, emotion or result. If the wording is unintelligible, preserve its uncertainty and original in evidence rather than inventing a fluent translation.
- Use neutral declarative prose. Do not editorialize, praise, mock, dramatize, invent emotions or make headline-style evaluations. Scene titles name actual events or topics, not the author's reaction.
- Start a new paragraph when the participant, action, interaction, topic or stage changes enough to make a distinct reading unit. One scene may contain several paragraphs. Never impose a fixed paragraph count, force one paragraph per collection chunk, or shorten the remaining source to fit context. Preserve unresolved gaps locally without turning every sentence into an audit statement.
- Put an elapsed time in HH:MM:SS only when it helps the reader. Do not convert elapsed minutes into the hour field of a Korean clock expression. Keep real-world clock times distinct from elapsed video time.

## Synthetic before/after examples

**Input scope:** A verified gameplay recording shows a player choosing an outfit and asking a companion for advice. The companion recommends a blue jacket for a trip; the player tries it, says the sleeves are too long, tries a gray jacket, then returns to blue after the companion mentions cold weather. They leave to buy food.

Do not write:

> ### 의상 선택의 위기 — 기나긴 고민
>
> 69시 15분경 「青いジャケットはどう？」(파란 재킷은 어때?)라는 발화가 자막에 남는다. 이후 「袖が長すぎる」(소매가 너무 길어)라고 말하는 모습이 분석된다. 여러 의상을 확인한 뒤 결국 출발한다.

Write:

> ### 의상 선택과 식료품 구입 준비
>
> 외출 준비를 하던 플레이어는 동행에게 어떤 옷이 좋을지 묻는다. 동행은 여행할 때 입기 좋겠다며 파란색 재킷을 권한다. 재킷을 입어 본 플레이어는 소매가 너무 길다고 말하고 회색 재킷으로 갈아입는다.
>
> 동행이 날씨가 추울 수 있다고 알려 주자 다시 파란색 재킷을 고른다. 두 사람은 옷 고르기를 마치고 식료품을 사러 나간다.

The improved passage retains the distinct alternatives, sleeve objection, reason for returning to blue and next action rather than condensing them. It has no source-language duplication, exaggerated title, or extraction narration.

**Input scope:** Only an automatic caption contains 「戻れないのかな」; no audio or interface is available. Speaker unknown.

Do not write: "그는 메뉴를 닫고 이전 화면으로 돌아갈 수 없다는 사실을 확인한다."

Write: "이전 화면으로 돌아갈 수 없는 것인지 묻는 내용이 확인된다. 실제로 돌아가기를 시도했는지, 화면에 어떤 안내가 표시됐는지는 확인되지 않는다."

Do not present a question as a confirmed outcome. The source-only qualification is necessary here; the appendix preserves the Japanese caption and unavailable modalities.

**Input scope:** A video elapsed time of 9,958 seconds.

Do not write: "165시 58분". Write "02:45:58" when the time is useful. Omit it if the chronological context is sufficient.

## Pre-delivery review

Compare the actual scene titles and entire paragraphs against this contract and all linked source records. A grammatically fluent summary with omitted details fails. A complete literal transcript dump with no readable narrative also fails. Review the narrative as a standalone account: does it tell the reader what happened, with appropriate uncertainty, rather than how the agent extracted it? Do not approve it merely because every record has a paragraph ID.

The deterministic renderer rejects clear out-of-range unquoted Korean hour/minute forms; it is not a natural-language style classifier. Quotations and code are preserved; semantic review must still catch ambiguous time forms, redundant foreign-language glosses, unnatural paragraphs, analytical narration and editorial titles.
