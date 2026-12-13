// the light: a bright, hazy, ordinary British day
const LIGHT = { sun: 0.78, sunC: 0xfff0d8, hemi: 0.72, sky: 0xd8e6f4, gnd: 0x7a8a5a, fog: 0xd5dee6, near: 140, far: 900 };
export const grumbleton = {
  id: 'grumbleton', name: 'Grumbleton', shop: 'Spendwells',
  shopping: ['pineapple', 'sausage', 'milk', 'tampons', 'loo'],
  // (quiet: done by something the combo line names as it happens, so finishing the challenge prints no message of its own)
  goals: [
    { id: 'list', label: 'Get everything on the shopping list', short: 'SHOPPING LIST', pts: 1000, quiet: true },
    { id: 'cones', label: 'Knock over 10 traffic cones', short: '10 CONES', n: 10, pts: 500, quiet: true },
    { id: 'camera', label: 'Trip the speed camera (over 30 mph)', short: 'SPEED CAMERA', pts: 500 },
    { id: 'lollipop', label: 'Hit the lollipop lady', short: 'LOLLIPOP LADY', pts: 700, quiet: true },
    { id: 'combo', label: 'Score 15,000 in one combo', short: 'BIG COMBO', pts: 1000 },
    { id: 'aisle', label: 'Find something from the middle aisle', short: 'MIDDLE AISLE', pts: 2000 },
    { id: 'express', label: 'Express checkout: return it in under 65 seconds', short: 'EXPRESS CHECKOUT', pts: 2000 },
    { id: 'return', label: 'Return the trolley to Spendwells', short: 'TROLLEY RETURNED', pts: 5000 },
  ],
  light: LIGHT,
  async load() {
    const [world, scenery, extras] = await Promise.all([
      import('../world.js?v=snd3'), import('../scenery.js?v=snd3'), import('../extras.js?v=snd3'),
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
