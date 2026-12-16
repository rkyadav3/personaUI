// Public, read-only: GET /api/home returns the member cards and every public offering for the home page.
import { createTagService } from '../server/tags.js';
import { homeFeed } from '../server/home.js';
import { createPlatformService } from '../server/platform.js';
import { publicTags } from '../shared/governance.js';
import { env } from '../server/config.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  // GET /api/home?brand=1: just the site name and accent, for the logo on every public page.
  if (req.query?.brand) {
    try {
      const settings = await createPlatformService().home();
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600');
      return res.status(200).json({ name: settings.siteName || env('SITE_NAME', 'Persona'), accent: settings.accent });
    }
    catch (e) { console.error(e); res.setHeader('Cache-Control', 'no-store'); return res.status(500).json({ error: 'Could not load the site name.' }); }
  }
  try {
    const [feed, settings, tagDefinitions] = await Promise.all([homeFeed(), createPlatformService().home(), createTagService().list(true)]);
    // The feed is the same for every visitor, so let Vercel's CDN serve it for 30s and refresh it in the background
    // afterwards. Most home page visits then skip the database entirely. Browsers still revalidate every time.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=300');
    return res.status(200).json({ ...feed, members: feed.members.map(member => ({ ...member, tags: publicTags(member.tags, tagDefinitions) })), name: settings.siteName || feed.name, settings, tagDefinitions: tagDefinitions.filter(tag => tag.visibility !== 'internal') });
  }
  catch (e) { console.error(e); res.setHeader('Cache-Control', 'no-store'); return res.status(500).json({ error: 'Could not load the members right now.' }); }
}
