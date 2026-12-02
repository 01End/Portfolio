// ============================================================
//  SITE CONTENT — edit this file to change anything on the site.
//  No layout code needs to change. Save and the site rebuilds.
// ============================================================

export const site = {
  // ---- identity -------------------------------------------------
  firstName: 'AHMED',
  lastName: 'KHALED',
  title: 'Machine Learning Engineer',
  tagline:
    'I build end-to-end ML systems — from raw data to deployed models — and the full-stack apps that put them in people’s hands.',
  eyebrow: '// machine learning engineer — portfolio v2.0',
  location: 'Egypt · UTC+2',
  status: 'open to work', // shown in the nav pill

  // HUD instrument layer (bottom-left live clock)
  hudLocation: 'gmt+2 eg', // short label shown before the time
  timeZone: 'Africa/Cairo', // IANA timezone the clock ticks in

  // ---- theme ----------------------------------------------------
  // Change the accent once here and the whole site follows.
  accent: '#e10600',

  // ---- contact --------------------------------------------------
  email: 'ahmedkhaledd.dev@gmail.com',
  socials: [
    { label: 'GitHub', short: 'gh', url: 'https://github.com/01End' },
    { label: 'LinkedIn', short: 'in', url: '#' }, // ← put your LinkedIn URL here
  ],

  // Drop your CV at public/cv/Ahmed-Khaled-CV.pdf then set this
  // to 'cv/Ahmed-Khaled-CV.pdf' — the button appears automatically.
  cvUrl: null,

  // ---- live assistant ("Ask my AI") -------------------------------
  // URL of the answer worker in /worker (see README). Leave null and the
  // assistant answers by quoting the best-matching passage instead.
  askEndpoint: null,

  // ---- about ----------------------------------------------------
  // The big statement that lights up token by token as you scroll.
  statement:
    'I like owning the whole pipeline: framing the problem, wrangling the data, training and evaluating models, and shipping them as real applications people use. When a model ships, I care about the boring parts too: leakage checks, tests and honest evaluation.',

  // Four tiles under the statement.
  capabilities: [
    { tag: 'pipelines', title: 'Data → deployed', text: 'Leakage-checked features, date-ordered splits, tested inference modules, apps on top.' },
    { tag: 'deep learning', title: 'Representations', text: 'Autoencoders and embeddings in TensorFlow and Keras, benchmarked against honest baselines.' },
    { tag: 'llm systems', title: 'RAG that cites', text: 'Chunking, retrieval, hybrid ranking and grounded generation, measured with evals.' },
    { tag: 'product', title: 'Full-stack', text: "React, Node, PostgreSQL and PWAs: the engineering that puts models in people's hands." },
  ],

  // Paragraphs the assistant searches (not shown as-is on the page).
  about: [
    'I’m Ahmed — a machine learning engineer who likes owning the whole pipeline: framing the problem, wrangling the data, training and evaluating models, and shipping them as real applications people can use.',
    'My work spans classical ML, deep learning, and retrieval-augmented generation — plus the full-stack engineering (React, Node, Firebase) needed to wrap models in products.',
    'When a model ships, I care about the boring-but-critical parts too: leakage checks, monotonicity constraints, tests, and honest evaluation.',
  ],

  // ---- journey (timeline) ----------------------------------------
  // PLACEHOLDERS — replace with your real education / work / certs.
  // tag: 'education' | 'work' | 'cert'
  timeline: [
    {
      period: '2021 — 2025',
      title: 'B.Sc. — [your degree]',
      place: '[your university]',
      note: 'Graduation project: deep-learning route embeddings with autoencoders.',
      tag: 'education',
    },
    {
      period: '2025',
      title: '[internship / job title]',
      place: '[company]',
      note: '[one line about what you built or shipped there]',
      tag: 'work',
    },
    {
      period: '2026',
      title: '[certificate name]',
      place: '[issuer — e.g. DeepLearning.AI]',
      note: '[replace these entries in src/data/site.js]',
      tag: 'cert',
    },
  ],

  // ---- skills ---------------------------------------------------
  skillGroups: [
    {
      name: 'ML / AI',
      tag: 'core',
      skills: [
        'Python', 'Pandas', 'NumPy', 'scikit-learn',
        'TensorFlow / Keras', 'XGBoost', 'RAG & LLMs', 'Streamlit',
      ],
    },
    {
      name: 'Full-Stack',
      tag: 'product',
      skills: [
        'JavaScript', 'React', 'Node.js', 'Firebase',
        'HTML / CSS', 'SQL / PostgreSQL', 'REST APIs', 'PWA',
      ],
    },
    {
      name: 'Practice',
      tag: 'craft',
      skills: [
        'Git', 'Docker', 'Pytest', 'Jupyter',
        'Data Viz', 'MLOps', 'Feature Engineering', 'Model Evaluation',
      ],
    },
  ],

  footerNote: 'designed & built from scratch',
};
