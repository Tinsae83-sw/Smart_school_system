const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'src', 'app', 'vp-academic');

function walk(d) {
  const out = [];
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const ACCENTS = '(?:teal|emerald|sky|indigo|blue|violet|purple|cyan|lime|fuchsia|pink|green)';
// any accent color -> orange (buttons, links, icons, badges)
const accentRe = new RegExp('(?<![a-zA-Z])' + ACCENTS + '-(?=\\d)', 'g');

// light tinted backgrounds on card-like lines -> white
const lightBgRe = new RegExp(
  '(?<![\\w:/-])bg-(?:slate|orange|amber|rose|red|emerald|teal|sky|blue|indigo|violet|purple|cyan|lime|fuchsia|pink|green)-(?:50|100|200)(?:\\/\\d+)?',
  'g'
);
const lightBgSlateRe = /(?<![\w:/-])bg-slate-(?:50|100|200|700\/\d+|800\/\d+|900\/\d+)(?:\/\d+)?/g;
// dark tinted card backgrounds -> standard dark card
const darkBgRe = /dark:bg-(?:slate|orange|amber|rose|red|emerald|teal|sky|blue|indigo|violet|purple|cyan|lime|fuchsia|pink|green)-(?:700|800|900)(?:\/\d+)?/g;

const cardLineRe = /rounded-(?:xl|lg|md)/;
const borderRe = /(^|[\s"'`{])(border|divide)(?=[\s"'`}/-]|$)/;
const padRe = /(^|[\s"'`{])p[xytblr]?-[0-9.\[]/;

for (const fp of walk(dir)) {
  const orig = fs.readFileSync(fp, 'utf8');
  let s = orig;

  // 1) accent colors -> orange everywhere
  s = s.replace(accentRe, 'orange-');

  // 2) card-like lines: flatten tinted backgrounds to white / standard dark card
  const lines = s.split('\n');
  const out = lines.map((line) => {
    if (cardLineRe.test(line) && borderRe.test(line) && padRe.test(line)) {
      line = line.replace(lightBgRe, 'bg-white');
      line = line.replace(lightBgSlateRe, 'bg-white');
      line = line.replace(darkBgRe, 'dark:bg-slate-800');
    }
    return line;
  });
  s = out.join('\n');

  if (s !== orig) {
    fs.writeFileSync(fp, s);
    console.log('updated', path.relative(dir, fp));
  } else {
    console.log('unchanged', path.relative(dir, fp));
  }
}
