// The four projects the neurons draw, in order. Facts come from
// projects.json (matched by id); this holds only the short telling (`brief`
// is the same in one breath, for phones) and which shape goes with it. Remove a project there and its chapter goes too.
export const chapters = [
  {
    id: 'endurance-recovery',
    shape: 'horse',
    metric: 'at-risk caught', // the big number counts from the first value to the second as you scroll
    label: 'of the horses that missed the recovery cutoff, flagged in time',
    text: 'Endurance riders have to judge, mid-race, whether a horse will recover before the next loop. My first system caught almost none of the ones that failed. A risk classifier on top changed that.',
    brief: 'Will this horse recover before the next loop? My first system missed almost every one that would not.',
    key: 'The horse is 986 dots. Red is the share caught.',
  },
  {
    id: 'fire-smoke',
    shape: 'building',
    metric: 'precision',
    label: 'precision, after I traced a diverging training run to its cause',
    text: 'A security camera sees several floors at once. The detector has to say which one is burning, without crying wolf at every noisy frame.',
    brief: 'It has to say which floor is burning, without crying wolf at every noisy frame.',
    key: '17 floors, 58 windows each. Red is a detection. Blinking ones are wrong.',
  },
  {
    id: 'tailix-search',
    shape: 'search',
    steps: ['One typed word', 'Two rankings', 'One list'],
    label: 'spelling and meaning, merged with Reciprocal Rank Fusion',
    text: 'Shoppers type in Gulf Arabic, misspell names, or describe what they want. One search matches the letters, the other matches the meaning.',
    brief: 'One search matches the letters, the other matches the meaning.',
    key: 'قطه is a common spelling of “cat”. Left list: matched by letters. Right list: matched by meaning. What both find turns red and rises. An illustration, ranked with the real formula.',
  },
  {
    id: 'ask-tailix',
    shape: 'basket',
    steps: ['“A kitten, 200 QAR”', 'A ready basket', 'Priced by code'],
    label: 'an LLM assistant that can’t invent a price',
    text: 'Pet owners know their pet and their budget, not the products. The model works out what the pet needs. Code sets every price and checks the stock.',
    brief: 'The model works out what the pet needs. Code sets every price and checks the stock.',
    key: 'Black dots: what the model picks. Red dots: what only code may set.',
  },
];
