// Who may read a checked essay. Run: node apps/noeos/test/essays.test.mjs
import assert from 'node:assert/strict';
import { ann, ben, essay, eve, read } from './essays-db.mjs';
const ref = '11111111-1111-4111-8111-111111111111'; await essay(ann, ref, 'He go home.', [{ original: 'He go', corrected: 'He goes' }]);
const mine = await read(ann, ref, ann); assert.equal(mine.length, 1); assert.equal(mine[0].submitted_text, 'He go home.'); assert.deepEqual(mine[0].writing_drafts.writing_prompts, { title: 'A day out', slug: 'a-day-out' }); console.log('PASS: a learner reads their own essay, with its task');
assert.equal((await read(ben, ref)).length, 0); assert.equal((await read(ben, ref, ann)).length, 0); console.log('PASS: another learner reads nothing, whoever they ask for');
const visitor = await read(null, ref).then((r) => r.length, () => 0); assert.equal(visitor, 0); console.log('PASS: a visitor reads nothing');
assert.equal((await read(eve, ref)).length, 1); assert.equal((await read(eve, ref, eve)).length, 0); console.log('PASS: an administrator could read it, so Noeos asks for the signed-in person by name and gets nothing');
process.exit(0);
