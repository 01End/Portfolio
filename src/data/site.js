// ============================================================
//  SITE CONTENT — edit this file to change anything on the site.
//  No layout code needs to change. Save and the site rebuilds.
// ============================================================

export const site = {
  // ---- identity -------------------------------------------------
  firstName: 'AHMED',
  lastName: 'KHALED',
  title: 'AI Engineer',
  tagline:
    'AI engineer in Doha. I build LLM assistants, Arabic and English search, and models that hold up in production.',
  location: 'Doha, Qatar · UTC+3',
  status: 'open to work', // shown in the nav pill
  lookingFor: 'AI engineer roles: LLM applications and production ML', // the assistant uses this
  // shown in the 30-second recruiter view (from the About text below)
  languages: 'Arabic (native) · English (fluent)',
  workAuth: 'Qatari Iqama holder',

  // ---- theme ----------------------------------------------------
  // Change the accent once here and the whole site follows.
  accent: '#e10600',

  // ---- contact --------------------------------------------------
  email: 'ahmedkhaledd.dev@gmail.com',
  socials: [
    { label: 'GitHub', short: 'gh', url: 'https://github.com/01End' },
    { label: 'LinkedIn', short: 'in', url: 'https://www.linkedin.com/in/akhaledk' },
  ],

  // Drop your CV at public/cv/Ahmed-Khaled-CV.pdf then set this
  // to 'cv/Ahmed-Khaled-CV.pdf' — the button appears automatically.
  cvUrl: null,

  // ---- live assistant ("Ask me") ---------------------------------
  // Where answers come from: api/ask.js, which runs next to the site on Vercel (see README). The copy of the
  // site on GitHub Pages has no functions, so it asks the one at `askHome`. Set askEndpoint to null to turn
  // live answers off; the assistant then quotes the best-matching passage.
  askEndpoint: '/api/ask',
  askHome: 'https://ahmedkh11.vercel.app',

  // One breath under "Say hello."
  contactLine: 'I’m looking for AI engineer roles: LLM applications and production ML. Based in Doha, with a Qatari Iqama. I speak Arabic and English.',

  // ---- about ----------------------------------------------------
  // The big statement that lights up token by token as you scroll. Keep it to three short lines.
  statement:
    'I build AI that holds up in production. The model decides what it’s good at. Code owns prices, stock and safety.',

  // Four tiles under the statement: the claim in one breath, then the tools behind it.
  capabilities: [
    { title: 'Tool use, not trust', text: 'The model picks the tool. Code enforces what the model must not decide.', tools: 'Claude API, structured outputs, streaming, prompt caching, Batch API' },
    { title: 'Arabic + English search', text: 'One search for the spelling, one for the meaning, merged into one list.', tools: 'Arabic-normalised trigrams, pgvector, Reciprocal Rank Fusion, image embeddings' },
    { title: 'Models with guardrails', text: 'Served behind real APIs, explained to the people who use them, with rules to fall back on.', tools: 'LightGBM, XGBoost, SHAP, FastAPI, Kafka, Docker' },
    { title: 'Evals over vibes', text: 'Every prompt or model change re-runs the tests. If the data can’t support a model, I shelve it.', tools: 'Evaluation suites, leak hunting, temporal holdouts' },
  ],
  // Paragraphs the assistant searches (not shown as-is on the page).
  about: [
    { title: 'About', text: 'I’m Ahmed Khaled Kamal, an AI engineer in Doha, Qatar (Qatari Iqama holder). I build LLM applications and production machine learning: assistants with tool use, hybrid retrieval in Arabic and English, and models served behind real APIs. I speak Arabic natively and English fluently.' },
    { title: 'At Tailix', text: 'At Tailix, a pet marketplace app in Qatar on iOS and Android, I’m the part-time AI engineer: I built the Ask Tailix shopping assistant, hybrid product search, photo search, schema-constrained LLM extraction, and the AI service behind every feature (Java, Spring Boot, Cloud Run).' },
    { title: 'At Mekdam', text: 'At Mekdam Software (Mekdam Holding Group) I’m an AI/ML trainee who joined as a machine learning engineer intern. I work on production systems: horse recovery time prediction, security alarm intelligence, fire and smoke detection, and a smart vehicle impound platform, delivered with coding agents.' },
    { title: 'How he ships models', text: 'When a model ships I care about the boring-but-critical parts: leakage checks, temporal holdouts, evaluation suites, rules fallbacks, rate limits and spend caps. I will shelve a model the data cannot support yet and propose collecting labels first.' },
  ],

  // ---- journey (timeline) ----------------------------------------
  // tag: 'education' | 'work' | 'cert'. Work comes first and large, with the projects
  // whose `org` starts with the same word as `place`. A note in (brackets) after a
  // work title moves to the line below it.
  timeline: [
    {
      period: 'Nov 2026 — now',
      title: 'AI Engineer (part-time)',
      place: 'Tailix · Doha',
      note: 'Ask Tailix assistant, hybrid and photo search, LLM extraction, and the AI service behind them.',
      tag: 'work',
    },
    {
      period: 'Apr 2026 — now',
      title: 'AI/ML Trainee',
      place: 'Mekdam Software · Doha',
      note: 'Joined as a machine learning engineer intern. Horse recovery prediction, alarm intelligence, fire and smoke detection, smart vehicle impound platform.',
      tag: 'work',
    },
    {
      period: 'Jul — Dec 2025',
      title: 'Diploma in Python & Machine Learning',
      place: 'Route Academy',
      note: '',
      tag: 'cert',
    },
    {
      period: 'Sep 2021 — Jun 2025',
      title: 'B.Sc. Computer Science',
      place: 'Misr University for Science and Technology (MUST)',
      note: 'GPA 3.63, Distinction.',
      tag: 'education',
    },
    {
      period: '2024',
      title: 'Cloud Training & Internship',
      place: 'Exlearn',
      note: 'Linux, AWS, DevOps.',
      tag: 'cert',
    },
  ],

  // ---- skills ---------------------------------------------------
  skillGroups: [
    {
      name: 'AI & LLMs',
      tag: 'core',
      skills: [
        'Claude API: tool use, structured outputs, streaming, prompt caching, Batch API',
        'RAG', 'Hybrid search', 'Text & image embeddings', 'pgvector', 'LLM evaluation', 'LangChain', 'LangGraph',
      ],
    },
    {
      name: 'Machine Learning',
      tag: 'models',
      skills: ['scikit-learn', 'LightGBM', 'XGBoost', 'TensorFlow / Keras', 'OpenCV', 'RetinaNet', 'SHAP', 'Conformal prediction'],
    },
    {
      name: 'Backend & MLOps',
      tag: 'production',
      skills: ['FastAPI', 'Spring Boot', 'Kafka', 'Docker', 'GCP Cloud Run', 'MLflow', 'Prometheus', 'GitHub Actions'],
    },
    {
      name: 'Code & Data',
      tag: 'craft',
      skills: [
        'Python', 'Java', 'SQL', 'TypeScript', 'React Native (Expo)', 'Bash', 'Claude Code (agentic development)',
        'Pandas', 'NumPy', 'PostgreSQL', 'MySQL', 'SQLite', 'DuckDB', 'ChromaDB',
      ],
    },
  ],

  footerNote: 'designed & built from scratch',
};
