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
    'I build AI products that hold up in production: LLM assistants with tool use, Arabic and English search, and machine learning models with honest evaluation.',
  eyebrow: '// ai engineer — llm applications · production ml',
  location: 'Doha, Qatar · UTC+3',
  status: 'open to work', // shown in the nav pill
  lookingFor: 'AI engineer roles: LLM applications and production ML', // the assistant uses this
  // shown in the 30-second recruiter view (from the About text below)
  languages: 'Arabic (native) · English (fluent)',
  workAuth: 'Qatari Iqama holder',

  // HUD instrument layer (bottom-left live clock)
  hudLocation: 'gmt+3 doha', // short label shown before the time
  timeZone: 'Asia/Qatar', // IANA timezone the clock ticks in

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
  // URL of the answer worker in /worker (see README). Leave null and the
  // assistant answers by quoting the best-matching passage instead.
  askEndpoint: null,

  // ---- about ----------------------------------------------------
  // The big statement that lights up token by token as you scroll.
  statement:
    'I build AI that holds up in production. The model decides what it is good at deciding, code owns prices, stock and safety, and every prompt or model change re-runs the evals. When the data cannot support a model yet, I say so and collect the labels first.',

  // Four tiles under the statement.
  capabilities: [
    { tag: 'llm apps', title: 'Tool use, not trust', text: 'Claude tool use, structured outputs, streaming, prompt caching and the Batch API, with code enforcing what the model must not decide.' },
    { tag: 'retrieval', title: 'Arabic + English search', text: 'Hybrid retrieval: Arabic-normalised trigrams and pgvector embeddings fused with Reciprocal Rank Fusion, plus image embeddings for photo search.' },
    { tag: 'production ml', title: 'Models with guardrails', text: 'LightGBM and XGBoost behind FastAPI, Kafka and Docker, with rules fallbacks, SHAP explanations and temporal holdouts.' },
    { tag: 'evaluation', title: 'Evals over vibes', text: 'Evaluation suites on every prompt or model change, leak hunting, and the honesty to shelve a model the data cannot support.' },
  ],

  // Paragraphs the assistant searches (not shown as-is on the page).
  about: [
    { title: 'About', text: 'I’m Ahmed Khaled Kamal, an AI engineer in Doha, Qatar (Qatari Iqama holder). I build LLM applications and production machine learning: assistants with tool use, hybrid retrieval in Arabic and English, and models served behind real APIs. I speak Arabic natively and English fluently.' },
    { title: 'At Tailix', text: 'At Tailix, a pet marketplace app in Qatar on iOS and Android, I’m the part-time AI engineer: I built the Ask Tailix shopping assistant, hybrid product search, photo search, schema-constrained LLM extraction, and the AI service behind every feature (Java, Spring Boot, Cloud Run).' },
    { title: 'At Mekdam', text: 'At Mekdam Software (Mekdam Holding Group) I’m an AI/ML trainee who joined as a machine learning engineer intern. I work on production systems for clients: horse recovery time prediction, UCAMS alarm intelligence, UCAMS fire and smoke detection, and a smart vehicle impound platform for a Qatari government client, delivered with coding agents.' },
    { title: 'How he ships models', text: 'When a model ships I care about the boring-but-critical parts: leakage checks, temporal holdouts, evaluation suites, rules fallbacks, rate limits and spend caps. I will shelve a model the data cannot support yet and propose collecting labels first.' },
  ],

  // ---- journey (timeline) ----------------------------------------
  // tag: 'education' | 'work' | 'cert'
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
