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
  // The page cut in two: what a model decides, and what code owns. Every row is one project
  // (`id` in projects.json) and opens its write-up, so each claim has to be true there.
  split: {
    question: 'Who decides?', // fills the screen on the way in, and is cut in half (cut.js)
    model: 'The model decides what it’s good at.',
    code: 'Code owns the rest.',
    rows: [
      { id: 'ask-tailix', model: 'Works out what the pet needs', code: 'Sets every price, checks the stock' },
      { id: 'tailix-extraction', model: 'Reads a photo of a vaccine booklet', code: 'Checks every field before it’s stored' },
      { id: 'alarm-intelligence', model: 'Sorts real alarms from false ones', code: 'Takes over when the model isn’t sure' },
      { id: 'tailix-photo-search', model: 'Finds the product in a photo', code: 'Decides when a costlier model is worth it' },
    ],
  },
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
  // work title moves to the line below it. `line` is what the page says about a job;
  // `note` is the longer version, for the assistant.
  timeline: [
    {
      period: 'Nov 2026 — now',
      title: 'AI Engineer (part-time)',
      place: 'Tailix · Doha',
      line: 'The AI in a pet marketplace app, and the service it runs on.',
      note: 'Ask Tailix assistant, hybrid and photo search, LLM extraction, and the AI service behind them.',
      tag: 'work',
    },
    {
      period: 'Apr 2026 — now',
      title: 'AI/ML Trainee',
      place: 'Mekdam Software · Doha',
      line: 'Joined as a machine learning engineer intern. Models and pipelines for horses, buildings, alarms and impounded cars.',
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

  // the last line under the jobs
  tools: 'Python, Java, SQL, Claude API, pgvector, LightGBM, FastAPI, Spring Boot, Kafka, Docker, Cloud Run',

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
