const light = { sun: 0.96, sunC: 0xfff2d6, hemi: 0.8, sky: 0xdcebf5, gnd: 0x6f8850, fog: 0xd3e2ec, near: 220, far: 1700 };

export const royal = {
  id: 'golf', name: 'Royal Grumbleton Golf Club', shop: 'Royal Grumbleton', starter: 'caddy',
  requires: { level: 'greenfingers', goals: 3 },
  preview: 'game-v2/golf.webp?v=bagforlife', previewAlt: 'A golf trolley in mid-air over the lake on the 1st at Royal Grumbleton, the course running down to the sea',
  shopping: ['balls', 'sarnie', 'cap', 'flask', 'pint'],
  goals: [
    { id: 'list', label: 'Complete the shopping list', short: 'SHOPPING LIST', pts: 1000 },
    { id: 'flags', label: 'Knock down 3 flagsticks', short: '3 FLAGSTICKS', n: 3, pts: 700 },
    { id: 'fifty', label: 'Do 50 mph', short: '50 MPH', pts: 600 },
    { id: 'drive', label: 'Beat the longest drive on the 1st: jump 36 m', short: 'CLUB RECORD', pts: 1500 },
    { id: 'loop', label: 'Loop the loop on the crazy golf', short: 'LOOPED', pts: 1200 },
    { id: 'return', label: 'Return the trolley to the caddy shack', short: 'TROLLEY RETURNED', pts: 5000 },
  ],
  ends: { pond: 'TROLLEY IN THE WATER HAZARD', void: 'OUT OF BOUNDS', stopped: 'UNPLAYABLE LIE' },
  light,
  ambience: 'garden', music: 'links',
  previewStops(W) {
    const start = W.start;
    return ['caddy', 'dave', 'demon', 'tank', 'pensioner', 'flatbed', 'green', 'kiddie', 'gold'].map((key, i) => {
      const x = start.x - 3.6 + i * 0.9, z = start.z - 2 - (i % 4) * 0.4, y = W.groundY(x, z);
      return { key, area: 'golf', light, at: { x, y, z }, yaw: 2.42, cam: { x: x + 2.25, y: y + 1.2, z: z - 3.4 }, look: { x: x - 0.28, y: y + 0.36, z: z + 0.55 } };
    });
  },
  async load() {
    const { buildLinks } = await import('./links.js?v=bagforlife');
    return { build: buildLinks };
  },
};
