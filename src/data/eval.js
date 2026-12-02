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
  ['Has he built an LLM assistant with tool use?', ['p-ask-tailix']],
  ['How does he stop the model from inventing prices?', ['p-ask-tailix']],
  ['Has he built search in Arabic?', ['p-tailix-search', 'about-2']],
  ['What is reciprocal rank fusion used for?', ['p-tailix-search', 'm-assistant']],
  ['Can customers search by taking a photo?', ['p-tailix-photo-search']],
  ['Has he extracted structured data with an LLM?', ['p-tailix-extraction']],
  ['What F1 did the fire detector reach?', ['p-fire-smoke']],
  ['Has he done computer vision?', ['p-fire-smoke', 'p-tailix-photo-search', 's-machine-learning']],
  ['Has Ahmed worked with horse racing data?', ['p-endurance-recovery']],
  ['What was the ROC-AUC of the risk classifier?', ['p-endurance-recovery']],
  ['How does he avoid data leakage?', ['p-customer-value', 'p-endurance-recovery', 'about-4']],
  ['Has he used Kafka in production?', ['p-ucams-alarms', 's-backend-mlops']],
  ['How does he explain model predictions to users?', ['p-ucams-alarms']],
  ['Has he worked for a government client?', ['p-vehicle-impound', 'about-3']],
  ['Does he use AI coding agents?', ['p-vehicle-impound', 's-code-data', 'about-3']],
  ['Where is he based?', ['profile', 'about-1']],
  ['Where does he work now?', ['t-1', 't-2', 'about-2', 'about-3']],
  ['What did he study, and where?', ['t-4']],
  ['Which vector databases has he used?', ['s-ai-llms', 's-code-data', 'p-tailix-search']],
  ['Does he know Java?', ['s-code-data', 'p-ask-tailix', 'about-2']],
  ['How many parameters does the digit model have?', ['m-digits']],
  ["How does this site's search work?", ['m-assistant']],
  ['Is he looking for a job?', ['profile']],
  ['How can I contact him?', ['contact']],
  ['What does he do when there are no labels to train on?', ['p-vehicle-impound', 'about-4']],
  // paraphrased on purpose: none of these use the words the answer is written in
  ['Has he shipped a chatbot?', ['p-ask-tailix']],
  ['Can he digitise scanned paperwork?', ['p-tailix-extraction']],
  ['Has he cut false positives in a detector?', ['p-fire-smoke']],
  ['Which gradient boosting libraries does he know?', ['s-machine-learning', 'p-endurance-recovery', 'p-ucams-alarms']],
  ['Has he deployed models in the cloud?', ['s-backend-mlops', 'p-ask-tailix', 'about-2']],
];
