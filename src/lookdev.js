// Look-dev showcase (?scene=lookdev): every tower type and level, four owners, squads on the roads,
// a capture that brings the dawn. Not a level of the campaign.
export const LOOKDEV = {
  id: 'look', name: 'Look-dev', ai: 'easy', par: 60,
  hint: 'Свет — у своих, сумерки — у чужих. Захвати башню, и над ней рассветёт.',
  towers: [
    { x: 2.0, z: 12.4, o: 'p', type: 'war', lvl: 3, u: 26 },
    { x: 6.8, z: 12.2, o: 'p', type: 'elf', lvl: 2, u: 14 },
    { x: 4.5, z: 10, o: 'p', type: 'forge', lvl: 2, u: 12 },
    { x: 1.6, z: 8.3, o: 'n', type: 'war', lvl: 1, u: 5 },
    { x: 7.3, z: 8.2, o: 'n', type: 'fort', lvl: 1, u: 8 },
    { x: 4.4, z: 6.2, o: 'e', type: 'war', lvl: 2, u: 18 },
    { x: 1.7, z: 3.8, o: 'e', type: 'elf', lvl: 1, u: 9 },
    { x: 7.1, z: 3.9, o: 'e2', type: 'forge', lvl: 3, u: 14 },
    { x: 4.5, z: 2.9, o: 'e3', type: 'fort', lvl: 2, u: 10 },
  ],
  roads: [[0, 2], [1, 2], [0, 3], [2, 3], [2, 4], [1, 4], [3, 5], [4, 5], [3, 6], [5, 6], [5, 7], [4, 7], [6, 8], [7, 8], [5, 8]],
  // scripted sends at the start: [from, to, owner]
  sends: [[0, 3, 'p'], [2, 4, 'p'], [5, 3, 'e'], [7, 4, 'e2']],
  warmup: 0.9, // seconds simulated before the first frame, so squads are already on the roads
};
