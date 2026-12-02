// Writes public/knowledge.json from src/data — the passages "Ask my AI" retrieves.
// The optional answer worker (worker/) reads this file from the live site and
// builds the prompt server-side, so it only ever answers from published content.
// Runs before every dev/build (see package.json); never edit the output by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { site } from '../src/data/site.js';
import { buildKnowledge } from '../src/js/knowledge.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const projects = JSON.parse(readFileSync(join(root, 'src/data/projects.json'), 'utf8'));
const passages = buildKnowledge(site, projects);
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

writeFileSync(join(root, 'public/knowledge.json'), JSON.stringify({ name, passages }, null, 1) + '\n');
console.log(`knowledge.json: ${passages.length} passages`);

// The hero shows how an LLM tokenizes the name. Precomputed here so the intro
// and the brackets on the name never wait for the 2 MB tokenizer chunk.
const { encode, decode } = await import('gpt-tokenizer/encoding/o200k_base');
const tokens = encode(name).map((id) => ({ id, text: decode([id]) }));
writeFileSync(join(root, 'src/data/name-tokens.json'), JSON.stringify({ text: name, tokens }, null, 2) + '\n');
console.log(`name-tokens.json: ${tokens.map((t) => `${JSON.stringify(t.text)}=${t.id}`).join(' ')}`);
