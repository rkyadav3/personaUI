// Commands, examples and tips for the admin assistant. These only fill the command box; the server
// still plans, validates and asks for approval. Areas are filtered by what the signed-in user can manage.
import { studioCatalog } from './studioAssistant.js';
import { describeInviteLimits } from './inviteLimits.js';

// [square brackets] mark the parts the user must fill in before sending.
export const STUDIO_COMMANDS = [
  { command: '/help', label: 'Show commands and tips', icon: 'book', area: null, template: '' },
  { command: '/how', label: 'Ask how to do something', icon: 'book', area: null, template: 'How do I [task]? Give me the steps and a command I can send.' },
  { command: '/post', label: 'Draft a post', icon: 'pen', area: 'posts', template: 'Write a draft post titled "[title]" about [topic], in [tone] tone, about [length] words.' },
  { command: '/publish', label: 'Publish a draft post', icon: 'pen', area: 'posts', template: 'Publish my draft post "[post title]".' },
  { command: '/drafts', label: 'List my drafts', icon: 'pen', area: 'posts', template: 'Which of my posts and files are still drafts?' },
  { command: '/topic', label: 'Create a topic', icon: 'book', area: 'topics', template: 'Create a topic called "[name]" described as: [description]' },
  { command: '/template', label: 'Create a writing template', icon: 'template', area: 'templates', template: 'Create a writing template called "[name]" with sections for [sections].' },
  { command: '/note', label: 'Add a text note to Library', icon: 'folder', area: 'files', template: 'Create a draft text file called "[name].md" in the [folder] folder with this text: [text]' },
  { command: '/folder', label: 'Create a folder', icon: 'folder', area: 'folders', template: 'Create a folder called "[name]".' },
  { command: '/event', label: 'Create an event', icon: 'calendar', area: 'updates', template: 'Create a published event called "[title]" on [date] from [start time] to [end time] at [location], with attendance form enabled.' },
  { command: '/announce', label: 'Post an announcement', icon: 'spark', area: 'updates', template: 'Publish an announcement titled "[title]" saying: [message]' },
  { command: '/item', label: 'Add a Store item', icon: 'layers', area: 'offerings', template: 'Add a [free or paid] Store item called "[title]" in the [category] category, priced at [amount], described as: [description]' },
  { command: '/price', label: 'Change a price', icon: 'layers', area: 'offerings', template: 'Change the price of "[item title]" to [amount].' },
  { command: '/greeting', label: 'Change persona greeting', icon: 'spark', area: 'persona', template: 'Update my persona greeting headline to "[headline]" and the subtitle to "[subtitle]".' },
  { command: '/chips', label: 'Set suggested questions', icon: 'spark', area: 'persona', template: 'Set my persona chat suggested questions to: [question 1]; [question 2]; [question 3].' },
  { command: '/look', label: 'Change the look', icon: 'refresh', area: 'look', template: 'Change my site accent to [colour] and the font to [font].' },
  { command: '/project', label: 'Add a project', icon: 'layers', area: 'projects', template: 'Add a project called "[title]" ([year]) using [technologies], summarised as: [summary]' },
  { command: '/sync', label: 'Sync AI knowledge', icon: 'refresh', area: 'knowledge', template: 'Sync my published files and posts into the AI knowledge index.' },
  { command: '/embed', label: 'Finish AI knowledge', icon: 'refresh', area: 'knowledge', template: 'Embed any knowledge chunks that are still waiting.' },
  { command: '/ai', label: 'Check what my persona knows', icon: 'spark', area: 'knowledge', template: 'How much of my AI knowledge is ready, and what should I publish or sync next?' },
  { command: '/orders', label: 'Unfulfilled orders', icon: 'layers', area: 'purchases', template: 'Which purchases are paid but not fulfilled yet?' },
  { command: '/social', label: 'Add a social link', icon: 'spark', area: 'socials', template: 'Add my [LinkedIn or GitHub] link [url].' },
  { command: '/bio', label: 'Update my profile', icon: 'pen', area: 'profile', template: 'Update my profile designation to "[designation]" and my purpose to: [purpose]' },
  { command: '/invite', label: 'Create an invite link', icon: 'plus', area: 'invites', template: 'Create an invite link labelled "[who it is for]" with [number] uses that expires in [days] days.' },
  { command: '/revoke', label: 'Revoke an invite link', icon: 'x', area: 'invites', template: 'Revoke the invite labelled "[label]".' },
  { command: '/enquiries', label: 'Review enquiries', icon: 'book', area: 'enquiries', template: 'List my open enquiries from the last [number] days and summarise what each person wants.' },
  { command: '/stats', label: 'Explain my activity', icon: 'spark', area: 'analytics', template: 'Explain my sales, earnings, profile views and persona conversations, and what I should improve.' },
  { command: '/user', label: 'Update a user account', icon: 'refresh', area: 'users', template: 'Lock the account with email [email].' },
];

export const STUDIO_TIPS = [
  { title: 'Name the exact item', text: 'Use the title as it appears in your admin, in quotes, for example “Change the price of "Intro to IoT" to 499”.' },
  { title: 'Say draft or publish', text: 'New posts, files and events stay as drafts unless you say “publish”. Published files and posts feed your AI persona after a sync.' },
  { title: 'Give full dates and times', text: 'Write “on 20 Jan from 5pm to 7pm”. Relative dates like “tomorrow” use your current time zone.' },
  { title: 'One goal per command', text: 'Ask for one change at a time for the clearest review. You can follow up with “also…” or “change that to…”.' },
  { title: 'Ask before you change', text: 'Questions such as “Which items have no price?” only read your data and never create a review.' },
  { title: 'Nothing changes without you', text: 'Every change shows a before and after preview. It is applied only when you choose Approve and apply.' },
  { title: 'Not sure how?', text: 'Type /how or ask “How do I…?” to get short steps, the admin page to open and a ready command.' },
  { title: 'Help your persona answer well', text: 'Give documents clear headings and keep one topic per section. Your persona finds the matching section, quotes it and cites it.' },
  { title: 'Keep AI knowledge fresh', text: 'Only published files and posts reach your persona. After publishing, use /sync and then /embed, or ask /ai what is still waiting.' },
];

const INVITE_TIP = user => ({ title: 'Invite limits', text: `Your invite links can have ${describeInviteLimits(user)}. Say who the link is for so you can find it later.` });

/** Tips for this user, including role-specific limits for the areas they can manage. */
export const studioTips = user => allowedAreas(user).has('invites') ? [...STUDIO_TIPS, INVITE_TIP(user)] : STUDIO_TIPS;

const GUIDE = [
  { id: 'start', label: 'How do I…', areas: ['posts', 'updates', 'offerings', 'persona', 'knowledge', 'profile'], examples: ['What can you do?', 'How do I add a paid Store item with a delivery file?', 'How do I create an event with an attendance form?', 'How do I make my persona answer questions about my courses?', 'How do I change my persona greeting and suggested questions?'] },
  { id: 'content', label: 'Writing & Library', areas: ['posts', 'templates', 'files', 'folders', 'topics'], examples: ['Write a draft post titled "What I learned building IoT sensors" about low-power design, about 600 words.', 'Create a folder called "Lecture notes" and a topic called "Machine learning".', 'Append a short FAQ section to my post "Getting started with RAG".', 'Which of my posts are still drafts?'] },
  { id: 'store', label: 'Store', areas: ['offerings', 'contributions', 'products', 'purchases'], examples: ['Add a paid Store item called "1:1 mentoring session" in the Consulting category, priced at 1500.', 'Which Store items have no price or no delivery file?', 'Mark the purchase from asha@example.com as fulfilled.', 'Hide the item "Old workshop recording" from the Store.'] },
  { id: 'events', label: 'Events & updates', areas: ['updates', 'responses'], examples: ['Create a published event called "Open office hours" next Friday from 5pm to 6pm online, with attendance form enabled.', 'How many people have responded to my "Open office hours" event?', 'Pin my latest announcement.'] },
  { id: 'persona', label: 'Persona & look', areas: ['persona', 'look', 'portfolio', 'customization', 'background', 'portrait'], examples: ['Set my persona chat suggested questions to: What do you teach?; What are your projects?; How can I hire you?', 'Change my site accent to blue and use a dark background.', 'Update my homepage greeting to "Hi, I build things for the web".'] },
  { id: 'profile', label: 'Profile & portfolio', areas: ['profile', 'projects', 'experience', 'talks', 'certificates', 'recognition', 'testimonials', 'stats', 'socials', 'domains', 'awards'], examples: ['Add a project called "Smart Farm" (2025) using ESP32 and React.', 'Add my LinkedIn link https://linkedin.com/in/your-name.', 'Add an experience entry: Senior Engineer at Acme, 2021 to 2024.'] },
  { id: 'knowledge', label: 'AI knowledge', areas: ['knowledge'], examples: ['How much of my AI knowledge is ready, and what should I publish or sync next?', 'Why can\'t my persona answer questions about my workshops?', 'Sync my published files and posts into the AI knowledge index.', 'Embed any knowledge chunks that are still waiting.'] },
  { id: 'insights', label: 'Insights & inbox', areas: ['analytics', 'enquiries'], examples: ['Explain my sales, earnings, views and persona conversations.', 'Show my paid sales trend for the last 30 days and explain what it means.', 'List my new enquiries and summarise what each person wants.'] },
  { id: 'accounts', label: 'Accounts & invites', areas: ['invites', 'users', 'payments'], examples: ['Create an invite link labelled "Spring cohort" with 20 uses that expires in 14 days.', 'Revoke the invite labelled "Old cohort".', 'Which user accounts are locked?'] },
];

const allowedAreas = user => new Set(studioCatalog(user).map(item => item.entity));

export const studioCommands = user => { const areas = allowedAreas(user); return STUDIO_COMMANDS.filter(item => !item.area || areas.has(item.area)); };

export function studioGuide(user) {
  const areas = allowedAreas(user);
  return GUIDE.map(group => ({ ...group, areas: group.areas.filter(area => areas.has(area)) })).filter(group => group.areas.length);
}

/** Matching slash commands while the user types "/ev…". Returns [] for normal text. */
export function matchStudioCommands(input, user) {
  const text = typeof input === 'string' ? input.trimStart() : '';
  if (!text.startsWith('/') || /\s/.test(text)) return [];
  const query = text.slice(1).toLowerCase();
  return studioCommands(user).filter(item => item.command.slice(1).startsWith(query) || item.label.toLowerCase().includes(query)).slice(0, 8);
}

/** Expand "/event" (optionally followed by details) into its template. Returns null when it is not a known command. */
export function expandStudioCommand(input, user) {
  const match = /^\s*(\/[a-z]+)\b\s*([\s\S]*)$/i.exec(typeof input === 'string' ? input : '');
  if (!match) return null;
  const found = studioCommands(user).find(item => item.command === match[1].toLowerCase());
  if (!found) return null;
  return { ...found, text: match[2].trim() ? `${found.template} ${match[2].trim()}`.trim() : found.template };
}

const PLACEHOLDERS = new Set(STUDIO_COMMANDS.flatMap(item => item.template.match(/\[[^\]]+\]/g) || []));
/** The first template placeholder the user has not filled in yet, such as "[date]". */
export const unfilledPlaceholder = text => (String(text || '').match(/\[[^\]\n]{1,40}\]/g) || []).find(token => PLACEHOLDERS.has(token)) || null;

// Short, contextual coaching shown under the command box while the user types. It never blocks sending; it
// points out the detail that most often makes a command vague, so the first review is the right one.
const has = (text, pattern) => pattern.test(text);
const TIME = /\b\d{1,2}(:\d{2})?\s?(am|pm)\b|\b\d{1,2}:\d{2}\b|\b(noon|midnight|all day)\b/i;
const DATE = /\b(today|tomorrow|tonight|next|this|on)\b|\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{4}-\d{2}-\d{2}\b|\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/i;

export function studioInputTip(input, user) {
  const text = typeof input === 'string' ? input.trim() : '';
  if (text.length < 8 || text.startsWith('/') || unfilledPlaceholder(text)) return '';
  const areas = allowedAreas(user);
  const creating = has(text, /\b(create|add|write|draft|new|make|post|publish|schedule)\b/i);
  if (areas.has('invites') && has(text, /\binvit(e|es|ation)\b/i) && creating) return `Invite links can have ${describeInviteLimits(user)}.`;
  if (has(text, /\b(event|webinar|meetup|workshop|session|class|office hours)\b/i) && creating) {
    if (!DATE.test(text)) return 'Add the date, such as “on 20 Jan” or “next Friday”.';
    if (!TIME.test(text)) return 'Add a start and end time, such as “from 5pm to 7pm”.';
  }
  if (has(text, /\b(paid|price|priced|cost|charge|fee)\b/i) && !/\d/.test(text) && !has(text, /\b(which|what|list|show|how)\b/i)) return 'Include the amount, such as “priced at 499”.';
  if (has(text, /\b(delete|remove|revoke|unpublish|hide)\b/i) && !/["“”']/.test(text)) return 'Put the exact title in quotes so the right record is chosen.';
  if (has(text, /\b(persona|ai|chat ?bot|assistant)\b/i) && has(text, /\b(doesn'?t|does not|can'?t|cannot|won'?t|wrong|missing|know|answer)\b/i)) return 'Tip: ask “/ai” to see what your persona can search and what is still a draft or waiting to sync.';
  if (creating && has(text, /\b(post|article|file|note|event|announcement)\b/i) && !has(text, /\b(publish|published|draft|live)\b/i)) return 'New items are saved as drafts. Add “publish” if it should go live now.';
  return '';
}
