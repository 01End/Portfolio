// The four projects the neurons draw, in order. Facts come from
// projects.json (matched by id); this holds only the telling in one breath, a
// short key to the picture, and which shape goes with it. The rest is in the write-up. Remove a project there and its chapter goes too.
export const chapters = [
  {
    id: 'endurance-recovery',
    shape: 'horse',
    metric: 'at-risk caught', // the big number counts from the first value to the second as you scroll
    label: 'of the horses that missed the recovery cutoff, flagged in time',
    text: 'Will this horse recover before the next loop? My first system missed almost every one that would not.',
    key: 'Red is the share caught.',
  },
  {
    id: 'fire-smoke',
    shape: 'building',
    metric: 'precision',
    label: 'precision, after I traced a diverging training run to its cause',
    text: 'The detector has to say which floor is burning, without crying wolf at every noisy frame.',
    key: 'Red is a detection. Blinking ones are wrong.',
  },
  {
    id: 'tailix-search',
    shape: 'search',
    steps: ['One typed word', 'Two rankings', 'One list'],
    label: 'spelling and meaning, merged with Reciprocal Rank Fusion',
    text: 'One search matches the letters, the other matches the meaning.',
    key: 'The word is قطه, “cat”. Red is what both lists found. An illustration, ranked with the real formula.',
  },
  {
    id: 'ask-tailix',
    shape: 'basket',
    steps: ['“A kitten, 200 QAR”', 'A ready basket', 'Priced by code'],
    label: 'an LLM assistant that can’t invent a price',
    text: 'The model works out what the pet needs. Code sets every price and checks the stock.',
    key: 'Black: what the model picks. Red: what only code may set.',
  },
];
