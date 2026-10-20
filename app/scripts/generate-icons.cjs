/**
 * Generates the app icon, Android adaptive icon layers, splash image, favicon
 * and the in-app robot image from the robot emoji artwork in assets/brand/
 * (Microsoft Fluent UI Emoji, MIT — see assets/brand/FLUENT-EMOJI-LICENSE.txt).
 *
 *   npm i -D @resvg/resvg-js   (or install it anywhere and set NODE_PATH)
 *   node scripts/generate-icons.cjs
 */
const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const PRIMARY = '#012A56'; // UMMA navy
const assets = path.join(__dirname, '..', 'assets');
const brand = path.join(assets, 'brand');

// The artwork is drawn on a 32×32 grid. Gradient/filter ids are kept as-is.
const inner = (file) => fs.readFileSync(path.join(brand, file), 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const COLOR = inner('robot-emoji.svg');
const MONO = inner('robot-emoji-mono.svg').replace(/#212121/g, '#FFFFFF');

/** Robot centred in a 1024 canvas, occupying `share` of the width. */
function robot(art, share) {
  const size = 1024 * share;
  const s = size / 32;
  const o = (1024 - size) / 2;
  return `<g transform="translate(${o} ${o}) scale(${s})">${art}</g>`;
}

const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg ?? ''}${body}</svg>`;
const navy = (rx = 0) => `<rect width="1024" height="1024" rx="${rx}" fill="${PRIMARY}"/>`;

const files = {
  // iOS / store icon: full-bleed square (the OS applies the corner mask).
  'icon.svg': [svg(robot(COLOR, 0.74), navy()), 'icon.png', 1024],
  // Android adaptive layers: artwork must sit inside the central 66% safe zone.
  'android-icon-foreground.svg': [svg(robot(COLOR, 0.56)), 'android-icon-foreground.png', 1024],
  'android-icon-background.svg': [svg('', navy()), 'android-icon-background.png', 1024],
  'android-icon-monochrome.svg': [svg(robot(MONO, 0.56)), 'android-icon-monochrome.png', 1024],
  'splash-icon.svg': [svg(robot(COLOR, 0.9)), 'splash-icon.png', 1024],
  'favicon.svg': [svg(robot(COLOR, 0.78), navy(232)), 'favicon.png', 96],
  // Transparent robot used by the in-app LogoMark.
  'robot.svg': [svg(robot(COLOR, 1)), 'brand/robot.png', 512],
};

for (const [name, [content, out, size]] of Object.entries(files)) {
  fs.writeFileSync(path.join(brand, name), content);
  const png = new Resvg(content, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.writeFileSync(path.join(assets, out), png);
  console.log('wrote', out, size);
}
