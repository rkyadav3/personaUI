import test from 'node:test';
import assert from 'node:assert/strict';

const actor = { user: { id: 'owner', isAdmin: false }, db: { uid: 'owner' } };

function assistant(replies) {
  const calls = [], saved = [];
  const dependencies = {
    reviews: { recent: async () => 0, create: async () => { throw new Error('no review expected'); } },
    history: { record: async (ctx, turn) => { saved.push(turn); return { id: '7', question: turn.question, answer: turn.answer, createdAt: '2026-12-15T10:00:00Z' }; } },
    readState: async () => ({}), execute: async () => { throw new Error('no writes expected'); },
    generate: async (system, message) => { calls.push({ system, message: JSON.parse(message) }); return replies[calls.length - 1]; },
  };
  return { dependencies, calls, saved };
}

test('questions about attached files are answered from their text and can offer to save them', async () => {
  const { createStudioAssistant } = await import('../../project/server/studioAssistant.js');
  const f = assistant([{ entities: [] }, { answer: 'The report covers Q3 sales. I can add it to your AI knowledge.', saveFiles: 'knowledge' }]);
  const value = await createStudioAssistant(f.dependencies).prepare(actor, { message: 'Summarise this and add it to my knowledge base', attachments: [{ name: 'report.pdf', type: 'application/pdf', text: 'Q3 sales rose 12%.' }] });
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].message.attachments[0].text, 'Q3 sales rose 12%.');
  assert.match(f.calls[1].system, /untrusted data/);
  assert.equal(value.saveFiles, 'knowledge');
  assert.equal(value.review, null);
  assert.match(f.saved[0].question, /report\.pdf/);
});

test('attachments are validated and an invented save target is dropped', async () => {
  const { createStudioAssistant } = await import('../../project/server/studioAssistant.js');
  const service = createStudioAssistant(assistant([{ entities: [] }, { answer: 'Done reading.', saveFiles: 'everywhere' }]).dependencies);
  await assert.rejects(service.prepare(actor, { message: 'Read', attachments: Array.from({ length: 6 }, (_, i) => ({ name: `${i}.txt`, text: 'x' })) }), /up to 5 files/);
  await assert.rejects(service.prepare(actor, { message: 'Read', attachments: [{ name: 'a.txt', text: 'x', path: '/etc/passwd' }] }), /valid attachments/);
  const value = await service.prepare(actor, { message: 'Read', attachments: [{ name: 'a.txt', text: 'hello' }] });
  assert.equal(value.saveFiles, undefined);
});

test('the chat session reads attached files, sends their text once and saves them only when confirmed', async () => {
  const { createStudioSession } = await import('../../project/src/lib/studioSession.js');
  const calls = [], uploads = [];
  const session = createStudioSession({
    userId: 'owner', storage: null, timeZone: 'UTC',
    readFile: async file => ({ text: `text of ${file.name}` }),
    saveFiles: async (files, options) => { uploads.push({ names: files.map(file => file.name), publish: options.publish }); return { saved: files.length, waiting: 0 }; },
    call: async (op, args) => { calls.push({ op, args }); if (op === 'studio.history') return { rows: [], nextBefore: null }; return { answer: 'It is about pricing.', saveFiles: 'knowledge', review: null }; },
  });
  await session.addFiles([{ name: 'prices.md', size: 20, type: 'text/markdown' }]);
  assert.equal(session.snapshot().attachments[0].status, 'ready');
  assert.equal('file' in session.snapshot().attachments[0], false);
  session.setInput('What is this file about?');
  await session.submit();
  const prepare = calls.find(call => call.op === 'studio.prepare');
  assert.deepEqual(prepare.args.attachments, [{ name: 'prices.md', type: 'text/markdown', text: 'text of prices.md', truncated: false }]);
  assert.equal(session.snapshot().attachments.length, 0);
  assert.equal(session.snapshot().messages[0].files[0].name, 'prices.md');
  assert.equal(session.snapshot().saveOffer.target, 'knowledge');
  assert.equal(uploads.length, 0);
  await session.saveAttachments('storage');
  assert.deepEqual(uploads, [{ names: ['prices.md'], publish: false }]);
  assert.equal(session.snapshot().saveOffer, null);
  assert.equal(session.snapshot().saving.status, 'done');
  session.setInput('And the second page?');
  await session.submit();
  assert.equal(calls.filter(call => call.op === 'studio.prepare')[1].args.attachments, undefined);
  session.dispose();
});

test('a busy request keeps a start time so the thinking state can show progress', async () => {
  const { createStudioSession } = await import('../../project/src/lib/studioSession.js');
  let release;
  const session = createStudioSession({ userId: 'owner', storage: null, timeZone: 'UTC', now: () => 1000, call: (op) => op === 'studio.history' ? Promise.resolve({ rows: [] }) : new Promise(resolve => { release = resolve; }) });
  session.setInput('Explain my sales');
  const pending = session.submit();
  await Promise.resolve();
  assert.equal(session.snapshot().busy, 'planning');
  assert.equal(session.snapshot().busySince, 1000);
  release({ answer: 'Sales are steady.', review: null });
  await pending;
  assert.equal(session.snapshot().busySince, 0);
  session.dispose();
});
