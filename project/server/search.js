// Run the same hybrid search, ranking and passage selection the website chat uses (for the Test a question box).
import { env } from './config.js';
import { embed } from './embed.js';
import { publishedPassages } from './knowledgeBoundary.js';
import { buildPassages, keywordQuery } from './retrieval.js';

export { keywordQuery };

export async function search(db, q, k = 12) {
  const query = String(q || '').trim().slice(0, 500);
  if (!query) return [];
  const [vec] = await embed([query], 'RETRIEVAL_QUERY');
  const { data, error } = await db.rpc('hybrid_search', {
    query_embedding: vec, keyword_query: keywordQuery(query), match_count: k,
    min_similarity: parseFloat(env('MIN_SIMILARITY', 0.6)), min_keyword_rank: parseFloat(env('MIN_KEYWORD_RANK', 0.2)),
  });
  if (error) throw new Error(error.message);
  return buildPassages(db, await publishedPassages(db, data), query);
}
