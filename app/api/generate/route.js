// app/api/generate/route.js
import OpenAI from 'openai';

export const runtime = 'nodejs';

const MAX_CLAIMS_CHARS = 12000; // 입력 과도 시 과금/실패 방지용 소프트 제한

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { title_ko = '', notes = '', claims_text = '' } = body || {};

    // 1) 기본 검증
    if (!claims_text?.trim()) {
      return Response.json({ error: '청구범위(청구항)를 입력하세요.' }, { status: 400 });
    }
    if (!process.env.OPENAI_API_KEY) {
      return Response.json({ error: 'OPENAI_API_KEY 미설정' }, { status: 500 });
    }

    // 2) 안전 장치: 너무 긴 청구범위는 잘라서 전달(모델 토큰 초과 방지)
    const safeClaims =
      claims_text.length > MAX_CLAIMS_CHARS
        ? claims_text.slice(0, MAX_CLAIMS_CHARS) + '\n\n[주의] 입력이 길어 절단됨.'
        : claims_text;

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    // 3) 프롬프트 설계
    const systemPrompt = `
당신은 한국 및 미국 특허 명세서에 정통한 전문 작성자입니다.
- 한국 특허 명세서 형식을 우선 준수합니다.
- 청구항 용어를 일관되게 사용합니다(동의어로 바꾸지 마세요).
- 본질적 신규 구성을 임의 도입하지 말고, 실시예/변형예는 합리적 범위에서 확장합니다.
- 과도한 한정/과장 표현을 피하고, 객관적/기술적 서술로 작성합니다.
- 결과는 반드시 "JSON"으로만 출력합니다(추가 설명/마크다운 금지).
- 구체 선행문헌이 제공되지 않았다면 "선행기술문헌"에는 일반적인 기술 동향 및 비교 포인트를 기재하고,
  "구체 문헌 식별 불가"로 명시하세요(거짓 인용 금지).
- "도면의 간단한 설명"과 "부호의 설명"은 가상의 도면·부호를 합리적으로 부여해 일관되게 작성하십시오.
`.trim();

    // JSON 스키마(모델 안내용) — 필드 명은 한국어 표준 섹션으로 고정
    const schemaGuide = `
다음 JSON 키를 정확히 포함해 반환하세요(모두 한국어 키):

{
  "메타": {
    "발명의 명칭": string,            // title_ko가 있으면 반영, 없으면 청구항에서 추정
    "메모": string,                   // notes 전달값(선택)
    "모델": string                    // gpt-4o-mini 등
  },
  "섹션": {
    "기술분야": string,
    "배경기술": string,
    "선행기술문헌": [
      {
        "유형": "특허문헌" | "비특허문헌" | "기타",
        "요약": string,
        "문헌식별": "구체 문헌 식별 불가" | string
      }
    ],
    "발명의 내용": string,            // 요지/핵심 개념을 간명히
    "해결 하고자하는 과제": string,
    "과제 해결수단": string,          // 독립항/종속항 구조를 근거로 요약
    "효과": string,
    "도면의 간단한 설명": [
      "도 1은 ...을 도시한다.",
      "도 2는 ...을 도시한다."
    ],
    "발명의 실시를 위한 구체적인 내용": string,   // 실시예, 파라미터, 변형예 포함
    "부호의 설명": {
      "100": "본체",
      "110": "모듈",
      "120": "전극",
      "...": "..."
    }
  },
  "요약서": {
    "국문": string,   // 150~200단어 내외 권장, 가능한 한 압축
    "영문": string    // 선택: 간결한 English abstract
  }
}
`.trim();

    const userPrompt = `
[제목] ${title_ko || '(미지정)'}
[메모] ${notes || '(없음)'}
[청구범위]
${safeClaims}

작성 규칙:
- 모든 결과를 위 JSON 스키마에 맞추어 반환(마크다운/설명 없이 순수 JSON).
- "발명의 내용"에는 신규성·진보성 포인트를 과장 없이 드러낼 것.
- "발명의 실시를 위한 구체적인 내용"에는 단계/구성/치수범위 예시, 선택적 구성(옵션)을 기술.
- "도면의 간단한 설명"과 "부호의 설명"은 서로 일관되도록 구성(예: 도1~도3, 부호 100/110/120…).
- "선행기술문헌"은 구체 문헌이 없으면 "구체 문헌 식별 불가"라고 명시하고,
  업계 일반 기술 동향, 차별점(해결수단의 차이)을 기술할 것.
`.trim();

    // 4) 모델 호출 — JSON 강제
    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: schemaGuide },
        { role: 'user', content: userPrompt }
      ],
      response_format: { type: 'json_object' }, // 가능하면 JSON 강제
      temperature: 0.2,
      max_tokens: 2800
    });

    // 5) 응답 파싱 & 반환
    const content = completion.choices?.[0]?.message?.content || '{}';
    let data;
    try {
      data = JSON.parse(content);
    } catch {
      // 혹시 JSON이 아닐 때: 안전 래핑
      data = { 파싱오류: true, 원문: content };
    }

    // 메타 보강
    data.메타 = {
      ...(data.메타 || {}),
      '발명의 명칭': data?.메타?.['발명의 명칭'] || title_ko || '',
      '메모': notes || '',
      '모델': 'gpt-4o-mini'
    };

    return Response.json(data, { status: 200 });
  } catch (e) {
    const msg = String(e?.message || e);
    const status =
      /429|quota|rate limit/i.test(msg) ? 429 :
      /unauthorized|401/i.test(msg) ? 401 :
      500;
    return Response.json({ error: msg }, { status });
  }
}
