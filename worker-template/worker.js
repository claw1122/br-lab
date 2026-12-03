/**
 * BR LAB — Cloudflare Worker AI 프록시 템플릿
 * ------------------------------------------------------------
 * 대시보드의 ⚙️ AI 두뇌 → ② Cloudflare Worker 프록시 모드에서 사용합니다.
 * 브라우저에 API 키를 두지 않고, Worker의 Secret에만 키를 보관합니다.
 *
 * 배포 (wrangler 3+)
 *   npm create cloudflare@latest br-lab-proxy   # 또는 이 파일만 worker.js로 사용
 *   npx wrangler secret put GEMINI_API_KEY      # 사용할 키 하나만
 *   npx wrangler secret put OPENAI_API_KEY
 *   npx wrangler deploy
 *
 * 요청 형식 (대시보드가 보내는 것)
 *   POST /
 *   { "messages": [{ "role": "user", "content": "오늘 브리핑" }],
 *     "system": "…시스템 프롬프트…" }
 * 응답 형식
 *   { "reply": "[하티비잡스] …" }
 */

const DEFAULT_MODEL = {
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o-mini'
};

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  };
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, cors(origin))
  });
}

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGIN || '*'; // 배포 후 대시보드 도메인으로 좁히세요.
    const origin = request.headers.get('Origin') || '';
    if (allowed !== '*' && origin && origin !== allowed) {
      return json({ error: 'origin_not_allowed' }, 403, allowed);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(allowed) });
    }
    if (request.method !== 'POST') {
      return json({ error: 'method_not_allowed' }, 405, allowed);
    }
    if (request.url.length > 2048) {
      return json({ error: 'request_too_large' }, 413, allowed);
    }

    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ error: 'invalid_json' }, 400, allowed);
    }

    const messages = Array.isArray(body.messages) ? body.messages.slice(-8) : [];
    if (!messages.length) return json({ error: 'messages_required' }, 400, allowed);
    const system = String(body.system || '').slice(0, 6000);
    const provider = body.provider || (env.GEMINI_API_KEY ? 'gemini' : 'openai');
    const model = body.model || DEFAULT_MODEL[provider];

    try {
      if (provider === 'gemini') {
        if (!env.GEMINI_API_KEY) return json({ error: 'gemini_key_missing' }, 500, allowed);
        const res = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/' +
            encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(env.GEMINI_API_KEY),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: messages.map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: String(m.content || '') }]
              })),
              generationConfig: { temperature: 0.4, maxOutputTokens: 800 }
            })
          }
        );
        if (!res.ok) return json({ error: 'upstream_error', status: res.status }, 502, allowed);
        const data = await res.json();
        const cand = data.candidates && data.candidates[0];
        const parts = cand && cand.content && cand.content.parts;
        const reply = parts ? parts.map((p) => p.text || '').join('') : '';
        if (!reply) return json({ error: 'empty_reply' }, 502, allowed);
        return json({ reply }, 200, allowed);
      }

      if (provider === 'openai') {
        if (!env.OPENAI_API_KEY) return json({ error: 'openai_key_missing' }, 500, allowed);
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + env.OPENAI_API_KEY
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: system }].concat(
              messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }))
            ),
            temperature: 0.4,
            max_tokens: 800
          })
        });
        if (!res.ok) return json({ error: 'upstream_error', status: res.status }, 502, allowed);
        const data = await res.json();
        const reply = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '';
        if (!reply) return json({ error: 'empty_reply' }, 502, allowed);
        return json({ reply }, 200, allowed);
      }

      return json({ error: 'unknown_provider' }, 400, allowed);
    } catch (err) {
      return json({ error: 'proxy_exception', message: String(err && err.message ? err.message : err) }, 500, allowed);
    }
  }
};
