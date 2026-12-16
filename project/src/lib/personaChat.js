/** The last few turns let the persona understand follow-ups such as "tell me more about that". */
export const chatHistory = messages => (Array.isArray(messages) ? messages : [])
  .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.text === 'string' && item.text.trim())
  .slice(-6).map(item => ({ role: item.role, text: item.text.trim().slice(0, 600) }));

export async function askPersona(slug, input, { signal, fetcher = fetch, history = [], requestId } = {}) {
  const message = typeof input === 'string' ? input.trim().slice(0, 500) : '';
  if (!message) throw new Error('Write a question first.');
  let response;
  try {
    response = await fetcher('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, message, history: chatHistory(history), ...(requestId ? { requestId } : {}) }), signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('The persona could not answer right now. Please try again.');
  }
  if (!response.ok) {
    let failure; try { failure = await response.json(); } catch { /* Non-JSON error page. */ }
    throw Object.assign(new Error(response.status === 429 ? 'Please wait a moment before asking another question.' : 'The persona could not answer right now. Please try again.'), { retryWithNewId: failure?.errors?.retry === 'new_request' });
  }
  let data;
  try { data = await response.json(); }
  catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('The persona could not answer right now. Please try again.');
  }
  if (typeof data?.reply !== 'string' || !data.reply.trim()) throw new Error('The persona returned an empty answer. Please try again.');
  const sources = Array.isArray(data.sources) ? [...new Set(data.sources.filter(source => typeof source === 'string').map(source => source.slice(0, 200)))].slice(0, 5) : [];
  return { reply: data.reply.trim().slice(0, 10000), sources, speech: typeof data.speech === 'string' ? data.speech.slice(0, 200) : null };
}
