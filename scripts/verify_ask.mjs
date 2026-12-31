// Does the assistant know when it does not know? Every question of the site's own test set, and a list
// that has nothing to do with the portfolio, against the evidence rule in src/js/knowledge.js.
import { readFileSync } from 'fs';
import { buildKnowledge, buildIndex, nameWords } from '../src/js/knowledge.js';
import { site } from '../src/data/site.js';
import { evalSet } from '../src/data/eval.js';

const J = JSON.parse(readFileSync(new URL('../src/data/projects.json', import.meta.url), 'utf8')), projects = J.projects || J;
const index = buildIndex(buildKnowledge(site, projects), { ignore: nameWords(site) }), ok = (q) => index.retrieve(q).evidence.ok;
const OFF = ['Can he fly a helicopter?', 'what is the capital of france', 'can he cook', 'does he like football', 'who won the world cup', 'write me a poem', 'what is his favourite colour', 'is he married', 'how old is he', 'what is the weather in doha', 'tell me a joke', 'does he own a dog', 'can he play the guitar', 'what car does he drive', 'recommend a restaurant', 'how do I bake bread', 'what is bitcoin worth', 'can he do surgery', 'who is the president', 'translate hello into french', 'what is his salary', 'does he smoke', 'is the earth flat', 'can he paint my house', 'what is 17 times 23'];
const missed = evalSet.filter(([q]) => !ok(q)).map(([q]) => q), fooled = OFF.filter(ok);
console.log(`answerable: ${evalSet.length - missed.length} of ${evalSet.length} go to the model; turned away: ${missed.join(' | ') || 'none'}`);
console.log(`off topic: ${OFF.length - fooled.length} of ${OFF.length} stopped before the model; let through: ${fooled.join(' | ') || 'none'}`);
if (missed.length > 2 || fooled.length > 2) { console.log('ASK FAILED'); process.exit(1); }
console.log('ASK PASSED');
