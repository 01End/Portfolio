// ============================================================
//  ASSISTANT EVAL SET — questions a recruiter might ask, each
//  labelled with the passage id(s) that answer it. The site runs
//  all of them against three retrievers on every page load and
//  publishes the misses. Ids come from src/js/knowledge.js:
//    profile, about-N, contact, s-<skill group>, p-<project id>,
//    t-N (timeline, once filled in) / experience, m-digits, m-assistant
//  A trailing * matches by prefix. Add a question whenever you
//  add content; do not tune questions to make the score go up.
// ============================================================

export const evalSet = [
  ['Has Ahmed worked with horse racing data?', ['p-endurance-recovery']],
  ['What did he use autoencoders for?', ['p-route-embeddings']],
  ['Does he know PostgreSQL?', ['s-full-stack', 'p-mektrackx']],
  ['Which project involves medical data?', ['p-heart-disease']],
  ['Can he build apps that work offline?', ['p-streakfit']],
  ['Has he built a RAG system?', ['p-rag-egyptian-schools', 'about-2']],
  ['How does he avoid data leakage?', ['p-endurance-recovery', 'about-3']],
  ['Which front-end frameworks does he use?', ['s-full-stack']],
  ['How many parameters does the digit model have?', ['m-digits']],
  ['Where is he based?', ['profile']],
  ['What was his graduation project?', ['p-route-embeddings', 't-*']],
  ['Has he done unsupervised learning?', ['p-heart-disease']],
  ['Does he write tests for his ML code?', ['p-endurance-recovery', 's-practice', 'about-3']],
  ['Can a model predict whether a song becomes a hit?', ['p-music-popularity']],
  ['Does he use Docker?', ['s-practice']],
  ["How does this site's search work?", ['m-assistant']],
  ['Which deep learning frameworks has he used?', ['s-ml-ai', 'p-route-embeddings']],
  ['Is he looking for a job?', ['profile']],
  ['How accurate is the handwriting recognizer?', ['m-digits']],
  ['Has he built a dashboard for operations teams?', ['p-mektrackx']],
  ['Has he shipped anything with Streamlit?', ['p-endurance-recovery', 's-ml-ai']],
  ['Which project helps students?', ['p-rag-egyptian-schools']],
  ['What matters to him when a model goes to production?', ['about-3']],
  ['Where has he worked before?', ['experience', 't-*']],
  ['How can I contact him?', ['contact']],
];
