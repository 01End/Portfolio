// ============================================================
//  "DRAW MY WORLD" — the ten things the sketch model knows, in the
//  order of its outputs (public/model/sketch.json), and what each one
//  points to on the site. Trained on Google's Quick, Draw! (CC BY 4.0).
//  To change the classes, retrain with scripts/train_sketch.py.
// ============================================================
export const SKETCH = [
  { name: 'basket', icon: '🧺', project: 'ask-tailix', line: 'Ask Tailix turns “a kitten, 200 QAR” into a ready basket.' },
  { name: 'cat', icon: '🐱', project: 'tailix-search', line: 'Tailix search finds the right cat food in Gulf Arabic, typos and all.' },
  { name: 'camera', icon: '📷', project: 'tailix-photo-search', line: 'Photo search: point a camera at any pet product to find it.' },
  { name: 'syringe', icon: '💉', project: 'tailix-extraction', line: 'Vaccine booklets, photographed, become validated health records.' },
  { name: 'horse', icon: '🐴', project: 'endurance-recovery', line: 'I predict how endurance horses recover between race loops.' },
  { name: 'campfire', icon: '🔥', project: 'fire-smoke', line: 'My detector finds fire and smoke, and says which floor.' },
  { name: 'alarm clock', icon: '⏰', project: 'ucams-alarms', line: 'Alarm Intelligence sorts security alarms into real, false and suspicious.' },
  { name: 'car', icon: '🚗', project: 'vehicle-impound', line: 'Impounded cars under GPS smart locks: alerts and battery forecasts.' },
  { name: 'diamond', icon: '💎', project: 'customer-value', line: 'Which customers are worth the most next quarter, without the leaks.' },
  { name: 'camel', icon: '🐫', project: null, line: 'Doha, Qatar: where I live and build.' },
];
