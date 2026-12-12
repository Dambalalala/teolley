const LIGHT = {
  neutral: { sun: 0.78, sunC: 0xfff0d8, hemi: 0.72, sky: 0xd8e6f4, gnd: 0x7a8a5a, fog: 0xd5dee6, near: 140, far: 900 },
  bright: { sun: 0.86, sunC: 0xfff3e0, hemi: 0.76, sky: 0xdce8f4, gnd: 0x7f8a60, fog: 0xd9e1e8, near: 150, far: 950 },
  damp: { sun: 0.6, sunC: 0xe6eefc, hemi: 0.8, sky: 0xd0dbe8, gnd: 0x66765a, fog: 0xc9d3dc, near: 80, far: 560 },
};
function stops(W) {
  const B = (lx, lf, h = 0) => { const p = W.botToWorld(lx, lf); return { x: p.x, y: W.groundY(p.x, p.z) + h, z: p.z }; };
  const top = (x, z, h = 0) => ({ x, y: W.groundY(x, z) + h, z });
  return [
    { key: 'dave', area: 'top', amb: 'muzak', light: LIGHT.neutral, at: top(-8.4, 27.2), yaw: 2.35, cam: top(-5.5, 24.3, 1.25), look: top(-9.2, 28.2, 0.42) },
    { key: 'pensioner', area: 'bot', amb: 'pond', light: LIGHT.damp, at: B(-12.6, 33.0), yaw: 1.2, cam: B(-16.7, 29.7, 1.2), look: B(-11.7, 34.0, 0.32) },
    { key: 'gold', area: 'bot', amb: 'carpark', light: LIGHT.bright, at: B(4, 103), yaw: 2.7, cam: B(7.4, 99.9, 1.2), look: B(3.2, 104, 0.4) },
  ];
}
export const grumbleton = {
  id: 'grumbleton', name: 'Grumbleton', shop: 'Spendwells',
  preview: 'game-v2/grumbleton.webp', previewAlt: 'Grumbleton’s terraced houses and downhill street',
  shopping: ['pineapple', 'sausage', 'milk', 'tampons', 'loo'],
  // (quiet: a trick, which the combo line names as it is done, so finishing the challenge prints no message of its own)
  goals: [
    { id: 'list', label: 'Complete the shopping list', short: 'SHOPPING LIST', pts: 1000 },
    { id: 'cones', label: 'Knock over 10 traffic cones', short: '10 CONES', n: 10, pts: 500 },
    { id: 'camera', label: 'Trip the speed camera (over 30 mph)', short: 'SPEED CAMERA', pts: 500 },
    { id: 'lollipop', label: 'Hit the lollipop lady', short: 'LOLLIPOP LADY', pts: 700 },
    { id: 'slide', label: 'Powerslide 15 metres', short: 'POWERSLIDE', pts: 600, quiet: true },
    { id: 'two', label: 'Ride on two wheels for 4 seconds', short: 'TWO WHEELS', pts: 600, quiet: true },
    { id: 'flip', label: 'Land a flip', short: 'FLIP LANDED', pts: 800, quiet: true },
    { id: 'spin', label: 'Land a 360', short: '360 LANDED', pts: 800, quiet: true },
    { id: 'combo', label: 'Bank a combo of 50,000', short: 'BIG COMBO', pts: 1000 },
    { id: 'aisle', label: 'Find something from the middle aisle', short: 'MIDDLE AISLE', pts: 2000 },
    { id: 'bigshop', label: 'Do a big shop: score 200,000', short: 'BIG SHOP', pts: 2000 },
    { id: 'express', label: 'Express checkout: return inside 65 seconds', short: 'EXPRESS CHECKOUT', pts: 2000 },
    { id: 'return', label: 'Return the trolley at Harrisons', short: 'TROLLEY RETURNED', pts: 5000 },
  ],
  light: LIGHT.neutral,
  previewStops: stops,
  async load() {
    const [world, scenery, extras] = await Promise.all([
      import('../world.js?v=steady'), import('../scenery.js?v=steady'), import('../extras.js?v=steady'),
    ]);
    return {
      build(scene) {
        world.buildWorldBase(scene);
        scenery.buildScenery(scene);
        extras.buildExtras();
      },
      release: world.releaseWorld,
    };
  },
};
