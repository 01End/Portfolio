// What each project says in one breath, and whose eye it is. The long versions live in projects.json.
export const LINES = [
  { id: 'ask-tailix', eye: 'cat', label: 'Shopping', line: '“A kitten, 200 riyals.”', cut: ['“A kitten,', '200 riyals.”'], fact: 'Say it in Arabic or English and the basket fills itself. The AI picks.', gold: 'Code sets every price.' },
  { id: 'endurance-recovery', eye: 'horse', label: 'Horse races', line: 'Which horse won’t recover in time?', cut: ['Which horse', 'won’t recover', 'in time?'], fact: 'It used to catch 9 in 100.', gold: 'Now it catches 44.' },
  { id: 'fire-smoke', eye: 'lens', label: 'Fire', line: 'Fire. Fourth floor.', cut: ['Fire.', 'Fourth floor.'], fact: 'It says which floor, and', gold: 'one bad frame can’t set it off.' },
  { id: 'vehicle-impound', eye: 'headlight', label: 'Impounded cars', line: 'Impounded, at home.', cut: ['Impounded,', 'at home.'], fact: 'The car stays in the driveway under a GPS lock.', gold: 'Alerts arrive live, and never twice.' },
  { id: 'alarm-intelligence', eye: 'siren', label: 'Alarms', line: 'Most alarms are false.', cut: ['Most alarms', 'are false.'], fact: 'It puts the real ones first,', gold: 'and says why.' },
  { id: 'tailix-search', eye: 'camel', label: 'Gulf Arabic', line: 'Typed wrong. Found right.', cut: ['Typed wrong.', 'Found right.'], fact: 'Gulf Arabic, a typo, or just a description:', gold: 'it finds the product.' },
  { id: 'tailix-photo-search', eye: 'button', label: 'Photos', line: 'No name? Take a photo.', cut: ['No name?', 'Take a photo.'], fact: 'It finds the product,', gold: 'or the closest thing to it.' },
  { id: 'tailix-extraction', eye: 'dog', label: 'Vet records', line: 'It reads the vet’s booklet.', cut: ['It reads the', 'vet’s booklet.'], fact: 'A photo becomes a health record.', gold: 'Code checks every field.' },
];
export const byEye = Object.fromEntries(LINES.map((l) => [l.eye, l]));
export const byId = Object.fromEntries(LINES.map((l) => [l.id, l]));
