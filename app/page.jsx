'use client';
import { useState } from 'react';
export default function Page() {
  const [titleKo, setTitleKo] = useState('');
  const [notes, setNotes] = useState('');
  const [claims, setClaims] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleGenerate() {
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title_ko: titleKo, notes, claims_text: claims }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`[${res.status}] ${text}`);
      const data = JSON.parse(text);
      const printable = data.spec_text || JSON.stringify(data, null, 2);
      setOutput(printable);
    } catch (e) {
      setErrorMsg(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 1200, margin: '20px auto', padding: 20, display: 'grid', gap: 20, gridTemplateColumns: '1fr 1fr' }}>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1>AI 특허명세서 생성기</h1>
        <input placeholder="발명의 명칭(한글)" value={titleKo} onChange={(e) => setTitleKo(e.target.value)} style={{ padding: 10 }} />
        <textarea placeholder="메모(선택)" value={notes} onChange={(e) => setNotes(e.target.value)} style={{ height: 100, padding: 10 }} />
        <textarea placeholder="여기에 특허청구범위를 붙여넣으세요" value={claims} onChange={(e) => setClaims(e.target.value)} style={{ height: 240, padding: 10 }} />
        <button onClick={handleGenerate} disabled={loading} style={{ padding: 12 }}>
          {loading ? '생성 중...' : '명세서 초안 생성'}
        </button>
        {errorMsg && <div style={{ color: 'red', whiteSpace: 'pre-wrap' }}>{errorMsg}</div>}
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>결과</h2>
        <textarea readOnly value={output} style={{ height: 480, padding: 10, whiteSpace: 'pre-wrap' }} />
      </section>
    </main>
  );
}