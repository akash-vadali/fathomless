// The only place tier names, points, depths and colours live.
export const TIERS = [
  { id: 'plankton', name: 'Plankton', points: 10, metres: 100, color: '#dcd6ee', what: 'the obvious answers', notes: ['Everyone waves at this one.', 'You and half the ocean.', 'Safe, shallow, a bit crowded.'] },
  { id: 'clever', name: 'Too Clever', points: 15, metres: 150, color: '#ff9a3c', what: 'jokes, puns, very literal answers', notes: ['Technically true. Noted.', 'The octopus rolls its eyes.', 'We see what you did there.'] },
  { id: 'schooler', name: 'Schooler', points: 30, metres: 300, color: '#62c9ff', what: 'well known, just past the obvious', notes: ['Solid. Plenty of company, though.', 'A step past the shallows.', 'Good, and you can go lower.'] },
  { id: 'rare', name: 'Rare', points: 60, metres: 600, color: '#ff5f6d', what: 'real knowledge most players skip', notes: ['Not many get this far down.', 'That took some knowing.', 'A proper drop.'] },
  { id: 'deep', name: 'Deep Cut', points: 85, metres: 850, color: '#b98cff', what: 'obscure, and correct', notes: ['It is very quiet down here.', 'Where did you even learn that?', 'Even the fish had to look it up.'] },
  { id: 'gem', name: 'One in a Krillion', points: 100, metres: 1000, color: '#ffe14a', what: 'one hidden gem per category', notes: ['That was the one. The only one.'] },
];
export const tier = id => TIERS.find(t => t.id === id);
export const SECONDS = 25;
