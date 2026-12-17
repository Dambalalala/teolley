// the light: a bright, hazy, ordinary British day
const LIGHT = { sun: 0.78, sunC: 0xfff0d8, hemi: 0.72, sky: 0xd8e6f4, gnd: 0x7a8a5a, fog: 0xd5dee6, near: 140, far: 900 };
export const grumbleton = {
  id: 'grumbleton', name: 'Grumbleton', shop: 'Spendwells',
  shopping: ['pineapple', 'sausage', 'milk', 'tampons', 'loo'],
  // The bonuses, each once a run and said nowhere: everything on the shopping list, ten traffic cones, the speed camera
  // (over 30 mph), the lollipop lady, 15,000 in one combo, something from the middle aisle, back in under 65 seconds,
  // and the trolley back at Spendwells.
  goals: [
    { id: 'list', pts: 1000 }, { id: 'cones', n: 10, pts: 500 }, { id: 'camera', pts: 500 }, { id: 'lollipop', pts: 700 },
    { id: 'combo', pts: 1000 }, { id: 'aisle', pts: 2000 }, { id: 'express', pts: 2000 }, { id: 'return', pts: 5000 },
  ],
  light: LIGHT,
  async load() {
    const [world, scenery, extras] = await Promise.all([
      import('../world.js?v=weather3'), import('../scenery.js?v=weather3'), import('../extras.js?v=weather3'),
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
