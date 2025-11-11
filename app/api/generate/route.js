import OpenAI from 'openai';
export const runtime = 'nodejs';

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { title_ko = '', notes = '', claims_text = '' } = body || {};
    if (!claims_text.trim()) {
      return Response.json({ error: '청구범위를 입력하세요.' }, { status: 400 });
    }
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return Response.json({ error: 'OPENAI_API_KEY 미설정' }, { status: 500 });
    }
    const client = new OpenAI({ apiKey });
    const systemPrompt = '당신은 KR/US 특허 명세서 전문가입니다.';
    const userPrompt = `[제목] ${title_ko}\n[메모] ${notes}\n[청구범위]\n${claims_text}`;

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      temperature: 0.2,
      max_tokens: 2000,
    });

    const content = completion.choices?.[0]?.message?.content || '';
    let data;
    try { data = JSON.parse(content); } catch { data = { spec_text: content }; }
    return Response.json(data, { status: 200 });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { status: 500 });
  }
}