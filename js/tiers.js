// The only place tier names, points and depths live.
export const TIERS = [
  { id: 'plankton', name: 'Plankton', points: 10, metres: 100, color: '#7fb7a8', what: 'The obvious answers.', notes: ['Everyone waves at this one on the way down.', 'You and half the ocean.', 'Safe, shallow, a bit crowded.'] },
  { id: 'clever', name: 'Too Clever', points: 15, metres: 150, color: '#f4c23d', what: 'Jokes, puns and very literal answers.', notes: ['Technically true. Noted.', 'The bell operator sighed audibly.', 'We see what you did there.'] },
  { id: 'schooler', name: 'Schooler', points: 30, metres: 300, color: '#f09a4a', what: 'Well known, just past the obvious.', notes: ['Solid. Plenty of company, though.', 'A step past the shallows.', 'Good, and you can go lower.'] },
  { id: 'rare', name: 'Rare', points: 60, metres: 600, color: '#ee7f63', what: 'Real knowledge most players skip.', notes: ['Not many get this far down.', 'That took some knowing.', 'A proper drop.'] },
  { id: 'deep', name: 'Deep Cut', points: 85, metres: 850, color: '#c79be0', what: 'Obscure, and correct.', notes: ['It is very quiet down here.', 'Where did you even learn that?', 'The lamp is earning its keep.'] },
  { id: 'gem', name: 'One in a Krillion', points: 100, metres: 1000, color: '#ffd95e', what: 'One hidden gem in every category.', notes: ['That was the one. The only one.'] },
];
export const tier = id => TIERS.find(t => t.id === id);
export const SECONDS = 25;
