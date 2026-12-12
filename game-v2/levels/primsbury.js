const DAWN = { sun: 0.95, sunC: 0xffe6c6, hemi: 0.8, sky: 0xdfe4f2, gnd: 0x86906a, fog: 0xf0ddd0, near: 170, far: 1050 };
// Where each trolley waits: all at the top of the hill, with the view behind it.
function stops(W) {
  const at = (x, z, h = 0) => ({ x, y: W.groundY(x, z) + h, z });
  return [
    { key: 'zookeeper', area: 'top', amb: 'park', light: DAWN, at: at(0, -3.5), yaw: 0.5, cam: at(2.3, 1.6, 1.3), look: at(-0.5, -4.6, 0.42) },
    { key: 'dave', area: 'top', amb: 'park', light: DAWN, at: at(-5.2, -1.2), yaw: 2.2, cam: at(-2.6, 2.8, 1.25), look: at(-5.9, -2.2, 0.42) },
    { key: 'pensioner', area: 'top', amb: 'park', light: DAWN, at: at(-3.6, 5.6), yaw: 1.2, cam: at(-0.4, 8.2, 1.3), look: at(-4.2, 4.8, 0.36) },
    { key: 'gold', area: 'top', amb: 'park', light: DAWN, at: at(4.9, 0.6), yaw: -0.8, cam: at(2.2, 4.6, 1.25), look: at(5.6, -0.6, 0.42) },
  ];
}
export const primsbury = {
  id: 'primsbury', name: 'Primsbury Park', shop: 'Primsbury Zoo', trolley: 'zookeeper',
  preview: 'game-v2/primsbury.webp', previewAlt: 'The view down Primsbury Hill at dawn, with the city on the horizon',
  listTitle: 'Animals’ dinner', shopping: ['cabbage', 'hay', 'fish', 'bananas', 'bone'],
  wet: 'TROLLEY FOUND IN CANAL', refund: 'The zoo thanks you. The chimp does not.',
  asks: { combo: 50000, shop: 200000, express: 60 },
  // (quiet: the combo line has already said it, so finishing the challenge prints no message of its own)
  goals: [
    { id: 'list', label: 'Fetch the animals’ dinner', short: 'DINNER IS SERVED', pts: 1000 },
    { id: 'lamps', label: 'Buzz 5 lamp posts', short: '5 LAMP POSTS', n: 5, pts: 500 },
    { id: 'canal', label: 'Jump the canal', short: 'CANAL JUMP', pts: 1500, quiet: true },
    { id: 'chimp', label: 'Chimp my ride', short: 'CHIMP MY RIDE', pts: 700, quiet: true },
    { id: 'penguin', label: 'Give a penguin a lift', short: 'PENGUIN ON BOARD', pts: 2000 },
    { id: 'pool', label: 'Launch off a penguin pool ramp', short: 'PENGUIN POOL', pts: 800, quiet: true },
    { id: 'slide', label: 'Powerslide 15 metres', short: 'POWERSLIDE', pts: 600, quiet: true },
    { id: 'flip', label: 'Land a flip', short: 'FLIP LANDED', pts: 800, quiet: true },
    { id: 'spin', label: 'Land a 360', short: '360 LANDED', pts: 800, quiet: true },
    { id: 'combo', label: 'Bank a combo of 50,000', short: 'BIG COMBO', pts: 1000 },
    { id: 'bigshop', label: 'Feeding time: score 200,000', short: 'FEEDING TIME', pts: 2000 },
    { id: 'express', label: 'Back before opening: return inside a minute', short: 'BEFORE OPENING', pts: 2000 },
    { id: 'return', label: 'Return the trolley to the zoo', short: 'TROLLEY RETURNED', pts: 5000 },
  ],
  light: DAWN, sunDir: [-0.62, 0.5, -0.6],
  previewStops: stops,
  async load() {
    const [park, scenery] = await Promise.all([import('../park.js?v=zoo2'), import('../parkscenery.js?v=zoo2')]);
    return {
      build(scene) { park.buildParkBase(scene); scenery.buildParkScenery(scene); },
      release: park.releasePark,
    };
  },
};
