// The stamps players choose from. Each is a ground colour plus a drawing in a 120 x 140 frame.
const INK = '#1b1a3a';
const eyes = (x1, x2, y, r = 4) => `<g fill="${INK}" stroke="none"><circle cx="${x1}" cy="${y}" r="${r}"/><circle cx="${x2}" cy="${y}" r="${r}"/></g>`;
const smile = (x, y, w = 7) => `<path d="M${x - w} ${y}q${w} ${w} ${w * 2} 0" fill="none"/>`;

export const STAMPS = [
  { id: 'rocket', label: 'Cohete', ground: '#ffd23f', art: `
    <path d="M46 84 32 104l16-4zM74 84l14 20-16-4z" fill="#ff5a4e"/>
    <path d="M51 98q9 24 18 0z" fill="#ff9a3c"/>
    <path d="M60 24c20 18 20 50 12 74H48c-8-24-8-56 12-74z" fill="#fff"/>
    <path d="M60 24c9 8 14 18 16 28H44c2-10 7-20 16-28z" fill="#ff5a4e"/>
    <circle cx="60" cy="68" r="8" fill="#6fc3ff"/>` },
  { id: 'planet', label: 'Planeta', ground: '#3b2f8f', art: `
    <circle cx="60" cy="68" r="26" fill="#ff9ecb"/>
    <path d="M37 58q22 8 44-5M36 76q20 10 42 10" fill="none"/>
    <path d="M36 74C12 88 20 98 60 80s48-36 24-32" fill="none" stroke="${INK}" stroke-width="11"/>
    <path d="M36 74C12 88 20 98 60 80s48-36 24-32" fill="none" stroke="#ffd23f" stroke-width="5"/>
    <g fill="#fff" stroke="none"><circle cx="28" cy="34" r="3"/><circle cx="92" cy="100" r="3"/><circle cx="84" cy="28" r="2"/></g>` },
  { id: 'cat', label: 'Gato', ground: '#39c98b', art: `
    <path d="M32 66 34 32l20 13h12l20-13 2 34c0 24-12 36-28 36S32 90 32 66z" fill="#ff9a3c"/>
    ${eyes(48, 72, 68)}<path d="M56 78h8l-4 5z" fill="${INK}"/>
    <path d="M60 83q-6 7-11 2M60 83q6 7 11 2M36 78l-13-3M36 85l-12 3M84 78l13-3M84 85l12 3" fill="none"/>` },
  { id: 'ghost', label: 'Fantasma', ground: '#ff5a4e', art: `
    <path d="M32 104V62a28 28 0 0 1 56 0v42l-9-9-10 9-9-9-9 9-10-9z" fill="#fff"/>
    ${eyes(50, 70, 62, 5)}<ellipse cx="60" cy="76" rx="5" ry="7" fill="${INK}"/>` },
  { id: 'cactus', label: 'Cactus', ground: '#ff9ecb', art: `
    <path d="M50 90V42a10 10 0 0 1 20 0v22h8V54a7 7 0 0 1 14 0v14a10 10 0 0 1-10 10H70v12z" fill="#39c98b"/>
    <path d="M50 76H40a10 10 0 0 1-10-10v-8a7 7 0 0 1 14 0v4h6" fill="#39c98b"/>
    <path d="M42 88h36l-5 20H47z" fill="#ff9a3c"/>${eyes(55, 65, 52, 2.6)}${smile(60, 59, 4)}` },
  { id: 'mushroom', label: 'Seta', ground: '#6fc3ff', art: `
    <path d="M46 70h28l4 26q-18 12-36 0z" fill="#fff"/>
    <path d="M26 72c0-26 16-40 34-40s34 14 34 40q-34 12-68 0z" fill="#ff5a4e"/>
    <g fill="#fff"><circle cx="60" cy="46" r="7"/><circle cx="40" cy="62" r="5"/><circle cx="80" cy="62" r="5"/></g>
    ${eyes(53, 67, 86, 3)}${smile(60, 92, 4)}` },
  { id: 'octopus', label: 'Pulpo', ground: '#ffe9a8', art: `
    <path d="M44 76Q40 98 24 92M50 80Q50 106 36 110M57 82Q58 104 53 116M76 76Q80 98 96 92M70 80Q70 106 84 110M63 82Q62 104 67 116" fill="none" stroke-width="12"/>
    <path d="M44 76Q40 98 24 92M50 80Q50 106 36 110M57 82Q58 104 53 116M76 76Q80 98 96 92M70 80Q70 106 84 110M63 82Q62 104 67 116" fill="none" stroke="#8a5cf0" stroke-width="6.5"/>
    <ellipse cx="60" cy="58" rx="28" ry="29" fill="#8a5cf0"/>
    ${eyes(50, 70, 60, 5)}${smile(60, 71)}` },
  { id: 'robot', label: 'Robot', ground: '#ff9a3c', art: `
    <path d="M60 44V30" fill="none"/><circle cx="60" cy="27" r="5" fill="#ff5a4e"/>
    <path d="M24 62h8v16h-8zM88 62h8v16h-8z" fill="#fff"/>
    <rect x="32" y="44" width="56" height="52" rx="8" fill="#6fc3ff"/>
    <rect x="40" y="54" width="40" height="18" rx="9" fill="#fff"/>${eyes(51, 69, 63)}
    <path d="M46 82h28v7H46zM55 82v7M65 82v7" fill="#fff"/>` },
  { id: 'frog', label: 'Rana', ground: '#ffffff', art: `
    <circle cx="42" cy="48" r="13" fill="#39c98b"/><circle cx="78" cy="48" r="13" fill="#39c98b"/>
    <ellipse cx="60" cy="76" rx="36" ry="27" fill="#39c98b"/>
    <circle cx="42" cy="47" r="7" fill="#fff"/><circle cx="78" cy="47" r="7" fill="#fff"/>${eyes(42, 78, 48, 3.5)}
    <path d="M38 78q22 18 44 0" fill="none"/>` },
  { id: 'pizza', label: 'Pizza', ground: '#39c98b', art: `
    <path d="M30 48q30-16 60 0L60 108z" fill="#ffd23f"/>
    <path d="M26 46q34-22 68 0 2 9-6 9-28-13-56 0-8 0-6-9z" fill="#ff9a3c"/>
    <g fill="#ff5a4e"><circle cx="50" cy="63" r="6"/><circle cx="71" cy="66" r="6"/><circle cx="59" cy="84" r="5"/></g>` },
  { id: 'egg', label: 'Huevo frito', ground: '#8a5cf0', art: `
    <path d="M30 58c4-22 26-26 40-20s26 18 22 36-22 14-30 24-28 6-30-10 -6-16-2-30z" fill="#fff"/>
    <circle cx="61" cy="66" r="16" fill="#ffd23f"/>${eyes(56, 67, 64, 2.6)}${smile(61, 71, 4)}` },
  { id: 'ufo', label: 'Platillo volante', ground: '#1f7a8c', art: `
    <path d="M44 78 32 108h56L76 78z" fill="#ffe9a8"/>
    <path d="M42 62a18 20 0 0 1 36 0z" fill="#6fc3ff"/>
    <ellipse cx="60" cy="68" rx="38" ry="13" fill="#ff5a4e"/>
    <g fill="#ffd23f"><circle cx="38" cy="68" r="4"/><circle cx="60" cy="72" r="4"/><circle cx="82" cy="68" r="4"/></g>` },
  { id: 'shark', label: 'Tiburón', ground: '#6fc3ff', art: `
    <path d="M60 26c16 12 24 34 24 54 0 18-10 28-24 28S36 98 36 80c0-20 8-42 24-54z" fill="#7d8bb5"/>
    <path d="M37 74 20 92l18 2M83 74l17 18-18 2" fill="#7d8bb5"/>
    <path d="M42 82q18-12 36 0-2 20-18 20T42 82z" fill="#fff"/><path d="m44 84 5 7 5-8 6 8 6-8 5 8 5-7" fill="none"/>
    ${eyes(49, 71, 64)}` },
  { id: 'dinosaur', label: 'Dinosaurio', ground: '#ff9ecb', art: `
    <path d="m34 62-9 4 7 8-9 5 9 7-6 8 12 2" fill="#ffd23f"/>
    <path d="M34 104V58c0-16 10-24 26-24h14c12 0 18 7 18 16s-6 15-16 15h-8v6l10 2v8H68v23z" fill="#39c98b"/>
    <path d="M70 56h20" fill="none"/>${eyes(62, 80, 46, 3.5)}` },
  { id: 'snail', label: 'Caracol', ground: '#39c98b', art: `
    <path d="M24 100h64c8 0 10-6 10-14V62q0-8-8-8t-8 8v20H40q-10 4-16 18z" fill="#ffe9a8"/>
    <path d="M86 55 80 40M94 55l6-15" fill="none"/><circle cx="80" cy="38" r="4" fill="#fff"/><circle cx="100" cy="38" r="4" fill="#fff"/>
    <circle cx="54" cy="70" r="24" fill="#ff5a4e"/><path d="M54 70q6-6 10 2t-8 12-18-6 6-24 24-2" fill="none"/>${smile(91, 70, 4)}` },
  { id: 'bee', label: 'Abeja', ground: '#8a5cf0', art: `
    <ellipse cx="44" cy="46" rx="12" ry="18" fill="#fff" transform="rotate(-28 44 46)"/><ellipse cx="76" cy="46" rx="12" ry="18" fill="#fff" transform="rotate(28 76 46)"/>
    <ellipse cx="60" cy="76" rx="25" ry="28" fill="#ffd23f"/><path d="M37 86q23 8 46 0M43 97q17 5 34 0" fill="none" stroke-width="7"/>
    ${eyes(51, 69, 66)}${smile(60, 74, 5)}` },
  { id: 'penguin', label: 'Pingüino', ground: '#ffd23f', art: `
    <path d="M32 78 22 92l12 2M88 78l10 14-12 2" fill="#3b2f8f"/><path d="M44 104h14v8H40zM62 104h14l4 8H62z" fill="#ff9a3c"/>
    <path d="M60 28c20 0 28 18 28 42s-8 36-28 36-28-12-28-36 8-42 28-42z" fill="#3b2f8f"/>
    <path d="M60 52q8-10 15-2c7 10 5 46-15 46S38 60 45 50q7-8 15 2z" fill="#fff"/>
    ${eyes(52, 68, 58)}<path d="M54 65h12l-6 8z" fill="#ff9a3c"/>` },
  { id: 'banana', label: 'Plátano', ground: '#6fc3ff', art: `
    <path d="M78 28l10-3 3 10c10 32-8 68-46 72-12 1-16-8-7-12 30-10 42-32 40-67z" fill="#ffd23f"/>
    <path d="m78 28 10-3 3 10-11 4z" fill="#a86f38"/>${eyes(70, 82, 72, 3)}${smile(74, 80, 4)}` },
  { id: 'avocado', label: 'Aguacate', ground: '#ff5a4e', art: `
    <path d="M60 26c13 0 15 16 19 28s10 16 10 28c0 17-13 27-29 27S31 99 31 82c0-12 6-16 10-28s6-28 19-28z" fill="#1f7a5c"/>
    <path d="M60 35c8 0 9 12 13 23s8 14 8 24c0 12-9 19-21 19s-21-7-21-19c0-10 4-13 8-24s5-23 13-23z" fill="#d8f0a0"/>
    <circle cx="60" cy="84" r="12" fill="#a86f38"/>${eyes(53, 67, 58, 3)}${smile(60, 64, 4)}` },
  { id: 'icecream', label: 'Helado', ground: '#ff9a3c', art: `
    <path d="M40 70h40l-20 44z" fill="#ffe9a8"/><path d="m48 72 18 28M72 72 54 100" fill="none" stroke-width="2"/>
    <path d="M34 66a26 26 0 1 1 52 0q0 8-7 8t-9-5q-3 9-10 9t-10-9q-2 5-9 5t-7-8z" fill="#ff9ecb"/>
    <circle cx="60" cy="34" r="6" fill="#ff5a4e"/>${eyes(51, 69, 56)}${smile(60, 62, 5)}` },
  { id: 'sun', label: 'Sol', ground: '#1f7a8c', art: `
    <path d="m60 26 8 14 15-7 1 16 16 1-7 15 13 9-14 8 7 15-16 1-1 16-15-7-7 13-8-13-15 7-1-16-16-1 7-15-13-8 13-9-7-15 16-1 1-16 15 7z" fill="#ff9a3c"/>
    <circle cx="60" cy="73" r="23" fill="#ffd23f"/>${eyes(51, 69, 70)}${smile(60, 79)}` },
  { id: 'bread', label: 'Tostada', ground: '#ffffff', art: `
    <path d="M34 60c-12-8-4-28 12-28h28c16 0 24 20 12 28v40q0 6-6 6H40q-6 0-6-6z" fill="#a86f38"/>
    <path d="M42 58c-9-6-4-18 6-18h24c10 0 15 12 6 18v40H42z" fill="#ffe9a8"/>
    <path d="M52 48h18v14H52z" fill="#ffd23f"/>${eyes(51, 69, 74)}${smile(60, 82)}` },
  { id: 'duck', label: 'Pato', ground: '#3b2f8f', art: `
    <path d="M36 74c-10 2-14 10-14 10 2 18 16 24 36 24 24 0 36-10 36-26 0-10-8-16-16-16z" fill="#ffd23f"/>
    <circle cx="52" cy="52" r="22" fill="#ffd23f"/><path d="M34 54 16 58q4 10 20 6z" fill="#ff9a3c"/>
    <path d="M60 84q10 12 22 0" fill="none"/>${eyes(44, 44, 46)}` },
  { id: 'moon', label: 'Luna', ground: '#1b6ca8', art: `
    <path d="M72 30a40 40 0 1 0 18 62c-30 4-46-34-18-62z" fill="#ffe9a8"/>
    ${eyes(39, 52, 68)}${smile(46, 78, 5)}
    <path d="m84 48 3 7 7 1-5 5 1 8-6-4-7 4 2-8-6-5 8-1z" fill="#ffd23f"/>` },
];

export const STAMP_IDS = STAMPS.map((s) => s.id);
export const stampById = (id) => STAMPS.find((s) => s.id === id);

// Paper outline with a bite taken out of the edge every 10 units.
const PAPER = (() => {
  const side = (n, dx, dy) => Array.from({ length: n }, () => `l${dx * 2} ${dy * 2}a3 3 0 0 0 ${dx * 6} ${dy * 6}l${dx * 2} ${dy * 2}`).join('');
  return `M0 0${side(12, 1, 0)}${side(14, 0, 1)}${side(12, -1, 0)}${side(14, 0, -1)}z`;
})();

// `postmark` is a room code to cancel the stamp with. Only ever pass a validated code.
export function stampSvg(id, { postmark = '' } = {}) {
  const { ground, art, label } = stampById(id);
  const mark = postmark && `
    <g class="postmark" fill="none" stroke="${INK}" stroke-width="2.5" opacity=".8">
      <circle cx="92" cy="26" r="22"/><circle cx="92" cy="26" r="17" stroke-width="1.5"/>
      <path d="M70 18q-8-5-16 0t-16 0-16 0M70 26q-8-5-16 0t-16 0-16 0M70 34q-8-5-16 0t-16 0-16 0"/>
      <text x="92" y="30.5" text-anchor="middle" font-size="12" stroke="none" fill="${INK}" font-family="'Saira Stencil One',sans-serif">${postmark}</text>
    </g>`;
  return `<svg class="stamp" viewBox="0 0 120 140" role="img" aria-label="Sello: ${label}">
    <path d="${PAPER}" fill="#fffdf6"/><rect x="10" y="10" width="100" height="120" fill="${ground}"/>
    <g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${art}</g>${mark}</svg>`;
}
