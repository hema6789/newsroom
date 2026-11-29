type Configuration = { provider: 'openai' | 'gemini'; model: string; key: string };
type TextPart = { text?: string };

export function readProvider(): Configuration | undefined {
  const provider = Deno.env.get('AI_PROVIDER');
  const model = Deno.env.get('AI_MODEL');
  const key = Deno.env.get('AI_API_KEY');
  if ((provider === 'openai' || provider === 'gemini') && model && /^[a-zA-Z0-9._-]+$/.test(model) && key) {
    return { provider, model, key };
  }
}

export async function getSuggestion(config: Configuration, instructions: string, content: string) {
  const { provider, model, key } = config;
  const signal = AbortSignal.timeout(20000);
  let text = '';
  if (provider === 'openai') {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, instructions, input: content, max_output_tokens: 1500, store: false }),
      signal,
    });
    if (!response.ok) throw new Error('OpenAI request failed');
    const output: { output?: { content?: TextPart[] }[] } = await response.json();
    text = (output.output ?? []).flatMap(({ content }) => content ?? []).map((part) => part.text ?? '').join('\n');
  } else {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: content }] }],
        generationConfig: { maxOutputTokens: 1500 },
      }),
      signal,
    });
    if (!response.ok) throw new Error('Gemini request failed');
    const output: { candidates?: { content?: { parts?: TextPart[] } }[] } = await response.json();
    text = (output.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('\n');
  }
  if (!text.trim()) throw new Error('Provider returned no suggestion');
  return text.trim().slice(0, 8000);
}
