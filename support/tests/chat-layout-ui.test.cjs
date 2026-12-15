const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { transformSync } = require('esbuild');
Module._extensions['.jsx'] = (module, file) => module._compile(transformSync(fs.readFileSync(file, 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, file);
Module._extensions['.css'] = () => {};
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter } = require('react-router-dom');
const render = (element, path = '/') => renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] }, element));

test('opening the public profile root shows Chat and keeps the portfolio Home link available', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { data: { name: 'Ravi' }, slug: 'ravi' }), '/p/ravi');
  assert.match(html, /aria-label="Message to Ravi"/);
  assert.match(html, /class="pf-chat-workspace"/);
  assert.match(html, /<a(?=[^>]*href="\/p\/ravi")(?=[^>]*aria-current="page")[^>]*>Chat<\/a>/);
  assert.match(html, /href="\/p\/ravi\/home"[^>]*>Home<\/a>/);
  assert.match(html, /href="\/p\/ravi\/home"[^>]*>View portfolio/);
  assert.doesNotMatch(html, /class="pf-hero[ "]/);
});

test('the explicit Home page still renders the portfolio and links Chat to the profile root', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { data: { name: 'Ravi', portfolio: { bio: 'My public introduction' } }, slug: 'ravi', sub: 'home' }), '/p/ravi/home');
  assert.match(html, /My public introduction/);
  assert.match(html, /class="pf-hero[ "]/);
  assert.match(html, /<a(?=[^>]*href="\/p\/ravi\/home")(?=[^>]*aria-current="page")[^>]*>Home<\/a>/);
  assert.match(html, /href="\/p\/ravi"[^>]*>Chat<\/a>/);
  assert.doesNotMatch(html, /aria-label="Message to Ravi"/);
});

test('existing explicit Chat links still open Chat and the editor still previews Home by default', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const props = { data: { name: 'Ravi' }, slug: 'ravi' };
  assert.match(render(React.createElement(PortfolioSite, { ...props, sub: 'chat' }), '/p/ravi/chat'), /aria-label="Message to Ravi"/);
  const preview = render(React.createElement(PortfolioSite, { ...props, preview: true }));
  assert.match(preview, /class="pf-hero[ "]/);
  assert.doesNotMatch(preview, /aria-label="Message to Ravi"/);
});

test('Chat displays the profile owner’s popular products below the profile overview with Store actions', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { slug: 'ravi', data: { name: 'Ravi', purpose: 'Profile introduction', contributions: [{ category: 'Books', offerings: [
    { id: 1, title: 'Free design guide', pricing: 'free', views: 20, clicks: 2, accessReady: true },
    { id: 2, title: 'Popular paid course', pricing: 'paid', price: 499, currency: 'INR', views: 10, clicks: 12, accessReady: true, ratingAvg: 4.8, ratingCount: 5 },
    { id: 3, title: 'Third product', pricing: 'free', views: 3, clicks: 1, accessReady: true },
    { id: 4, title: 'Fourth product', pricing: 'free', views: 1, clicks: 0, accessReady: true },
  ] }] } }), '/p/ravi');
  assert.match(html, /aria-label="Popular products"/);
  assert.ok(html.indexOf('Profile introduction') < html.indexOf('Popular products'));
  assert.ok(html.indexOf('Popular paid course') < html.indexOf('Free design guide'));
  assert.doesNotMatch(html, /Fourth product/);
  assert.match(html, /Buy now/); assert.match(html, /Get free/);
  assert.match(html, /Rate this offering/);
  assert.match(html, /href="\/p\/ravi\/store"/);
  assert.match(html, /aria-label="Message to Ravi"/);
});

test('Chat popular products honours hidden categories and a disabled Store', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  for (const data of [
    { name: 'Ravi' },
    { name: 'Ravi', page: { sections: { store: false } }, portfolio: { products: [{ title: 'Private product' }] } },
    { name: 'Ravi', page: { placement: { Books: 'hidden' } }, contributions: [{ category: 'Books', offerings: [{ id: 1, title: 'Private product', clicks: 1000 }] }] },
  ]) {
    const html = render(React.createElement(PortfolioSite, { data, slug: 'ravi' }), '/p/ravi');
    assert.doesNotMatch(html, /Popular products|Private product/);
    assert.match(html, /aria-label="Message to Ravi"/);
  }
});

test('Chat can recommend Store products without interaction data and explains unavailable checkout', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { data: { name: 'Ravi', portfolio: { products: [{ id: 'guide', title: 'New guide', pricing: 'free', accessReady: false }] } }, slug: 'ravi' }), '/p/ravi');
  assert.match(html, /Popular products/); assert.match(html, /New guide/);
  assert.match(html, /Delivery file coming soon/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Get free<\/button>/);
});

test('Chat popularity ranks by real clicks then views without changing the Store ordering', async () => {
  const { popularChatProducts } = await import('../../project/src/lib/chatProducts.js');
  const items = [
    { id: 'untracked' }, { id: 'viewed', views: 200 }, { id: 'clicked', clicks: 10 },
    { id: 'clicked-viewed', clicks: 10, views: 30 },
  ];
  assert.deepEqual(popularChatProducts(items).map(item => item.id), ['clicked-viewed', 'clicked', 'viewed']);
  assert.deepEqual(items.map(item => item.id), ['untracked', 'viewed', 'clicked', 'clicked-viewed']);
  assert.deepEqual(popularChatProducts([{ id: 'first' }, { id: 'second' }]).map(item => item.id), ['first', 'second']);
});

test('Admin displays newest exchanges first, with the question above its reply', () => {
  const { StudioConversation } = require('../../project/src/components/StudioAssistant.jsx');
  const messages = [{ id: '1:q', role: 'user', text: 'Older question' }, { id: '1:a', role: 'assistant', text: 'Older answer' }, { id: '2:q', role: 'user', text: 'Newest question' }, { id: '2:a', role: 'assistant', text: 'Newest answer' }];
  const html = render(React.createElement(StudioConversation, { messages }));
  assert.ok(html.indexOf('Newest question') < html.indexOf('Newest answer'));
  assert.ok(html.indexOf('Newest answer') < html.indexOf('Older question'));
  assert.match(html, /aria-label="Admin assistant conversation"/);
  assert.equal(messages[0].text, 'Older question');
});

test('Admin history exposes loading, errors, retry and older-message controls', () => {
  const { StudioConversation } = require('../../project/src/components/StudioAssistant.jsx');
  const loading = render(React.createElement(StudioConversation, { messages: [], historyBusy: true }));
  assert.match(loading, /Loading.*history/); assert.match(loading, /role="status"/);
  const error = render(React.createElement(StudioConversation, { messages: [], historyError: 'Cannot load history', onLoadOlder() {} }));
  assert.match(error, /Cannot load history/); assert.match(error, /Retry/);
  const older = render(React.createElement(StudioConversation, { messages: [], historyBefore: '25', onLoadOlder() {} }));
  assert.match(older, /Load older/);
});

test('Admin keeps the typing form above the existing conversation box', () => {
  const StudioAssistant = require('../../project/src/components/StudioAssistant.jsx').default;
  const html = render(React.createElement(StudioAssistant, { user: { id: 'owner' } }));
  assert.ok(html.indexOf('studio-command-input') < html.indexOf('Admin assistant conversation'));
});

test('public chat has an accessible multiline composer after the suggestions', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { data: { name: 'Ravi' }, slug: 'ravi', sub: 'chat', preview: true }));
  assert.match(html, /<textarea[^>]*aria-label="Message to Ravi"/);
  assert.match(html, /maxLength="500"/); assert.match(html, /aria-label="Send message"/);
  assert.ok(html.indexOf('pf-chat-prompts') < html.indexOf('pf-chat-composer'));
  assert.ok(html.indexOf('pf-conversation') < html.indexOf('pf-chat-composer'));
});

test('the persona ball stays outside the scrolling conversation and the composer has a separate dock', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { data: { name: 'Ravi' }, slug: 'ravi', sub: 'chat', preview: true }));
  const log = html.match(/<div[^>]*class="pf-conversation[^"]*"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(log, 'Conversation remains a labelled scrollable log');
  assert.doesNotMatch(log[1], /<canvas|pf-chat-orb/);
  assert.ok(html.indexOf('pf-chat-orb') < html.indexOf('pf-conversation'));
  assert.ok(html.indexOf('pf-conversation') < html.indexOf('pf-chat-dock'));
  assert.ok(html.indexOf('pf-chat-dock') < html.indexOf('pf-chat-composer'));
});

test('the dedicated Chat page has no outer glass chatbot box and honours hidden-ball settings', () => {
  const PortfolioSite = require('../../project/src/components/portfolio/PortfolioSite.jsx').default;
  const html = render(React.createElement(PortfolioSite, { data: { name: 'Ravi' }, slug: 'ravi', sub: 'chat', preview: true }));
  assert.match(html, /pf-chat-workspace/);
  assert.doesNotMatch(html, /class="[^"]*\blg\b[^"]*pf-chat-(?:panel|workspace)/);
  for (const data of [{ name: 'Ravi', page: { ball: { show: false } } }, { name: 'Ravi', bg: { ball: false } }]) {
    const hidden = render(React.createElement(PortfolioSite, { data, slug: 'ravi', sub: 'chat', preview: true }));
    assert.doesNotMatch(hidden, /<canvas|class="pf-chat-orb"/);
    assert.match(hidden, /aria-label="Send message"/);
  }
});

test('the ball adapts to short viewports while reserving room for messages and typing controls', async () => {
  const { chatOrbSize } = await import('../../project/src/lib/chatLayout.js');
  assert.equal(chatOrbSize(220, 664, 120), 220);
  assert.equal(chatOrbSize(320, 420, 140), 184);
  assert.equal(chatOrbSize(220, 240, 130), 36);
  assert.equal(chatOrbSize(140, 600, 180), 140);
});

test('public chat panel expands to the visible viewport, including the mobile keyboard', async () => {
  const { chatPanelHeight } = await import('../../project/src/lib/chatLayout.js');
  assert.equal(chatPanelHeight(220, { height: 900, offsetTop: 0 }), 664);
  assert.equal(chatPanelHeight(180, { height: 480, offsetTop: 80 }), 364);
  assert.equal(chatPanelHeight(600, { height: 400, offsetTop: 0 }), 200);
});

test('Enter sends, Shift+Enter adds a line, and IME composition never submits early', async () => {
  const { shouldSubmitChat } = await import('../../project/src/lib/chatLayout.js');
  assert.equal(shouldSubmitChat({ key: 'Enter' }), true);
  for (const event of [{ key: 'Escape' }, { key: 'Enter', shiftKey: true }, { key: 'Enter', isComposing: true }, { key: 'Enter', nativeEvent: { isComposing: true } }, { key: 'Enter', keyCode: 229 }]) assert.equal(shouldSubmitChat(event), false);
});
