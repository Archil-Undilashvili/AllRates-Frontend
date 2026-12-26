// სეზონური ლოგოს გადამრთველი.
//   node scripts/seasonal-logo.js winter    → ზამთრის ლოგო (ქუდი + თოვლი) და ზამთრის ფავიკონი
//   node scripts/seasonal-logo.js standard  → სტანდარტული ლოგო და ფავიკონი (assets/logo-standard/)
// მთავარ გვერდზე თოვა ცალკეა: index.html-ში js/snow.js-ის ხაზი.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mode = process.argv[2];
if (!['winter', 'standard'].includes(mode)) { console.error('გამოყენება: node scripts/seasonal-logo.js winter|standard'); process.exit(1); }
const src = mode === 'winter'
  ? { svg: 'assets/seasonal/winter-favicon.svg', png: 'assets/seasonal/winter-favicon-192.png' }
  : { svg: 'assets/logo-standard/favicon.svg', png: 'assets/logo-standard/favicon-192.png' };
fs.copyFileSync(path.join(root, src.svg), path.join(root, 'favicon.svg'));
fs.copyFileSync(path.join(root, src.png), path.join(root, 'favicon-192.png'));
const headerPath = path.join(root, 'partials/header.html');
let header = fs.readFileSync(headerPath, 'utf8').replace('<div class="site-header seasonal-winter">', '<div class="site-header">');
if (mode === 'winter') header = header.replace('<div class="site-header">', '<div class="site-header seasonal-winter">');
fs.writeFileSync(headerPath, header);
console.log(`ლოგო: ${mode}`);
