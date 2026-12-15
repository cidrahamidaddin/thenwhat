/*
  Draws the "My 2027 goals" image on a <canvas>.

  A canvas is a blank picture you draw on with JavaScript: rectangles,
  circles, paths and text, one call at a time. When it's done, canvas.toBlob()
  turns it into a PNG file we can share or save.

  The image is 1080×1350 (4:5, the tallest shape X shows in full in the feed).
  It always uses the light colors, whatever mode the app is in, so every
  shared image looks the same.
*/
import { categorySlug } from '../lib/goals.js';
import { t, num, getLang, categoryLabel } from '../lib/i18n.js';
import { YEAR } from '../lib/dates.js';

export const WIDTH = 1080;
export const HEIGHT = 1350;

// The app's web address, shown on the image and in the share caption.
export const SITE = 'thenwhat.web.app';
export const HASHTAG = '#ThenWhat_2027';

// The image comes in light and dark, with the same colors as the app's
// light and dark mode (tokens.css). C = page colors, CAT = category colors.
const THEMES = {
  light: {
    C: {
      bg: '#FAF6ED', text: '#1F4746', accent: '#2E7D7B', soft: '#4C6A69', border: '#ECE5D6',
      lid: '#F5A89A', glassLine: '#CFC8B8',
    },
    CAT: {
      academic: '#8A6410', career: '#1F6E6C', health: '#2E7D7B', personal: '#B8483A',
      relationships: '#A8445E', money: '#6E6A1E', religion: '#3F6378', other: '#4C6A69',
    },
  },
  dark: {
    C: {
      bg: '#161718', text: '#F0EFEC', accent: '#6AB0AF', soft: '#ADB0B2', border: '#2E3133',
      lid: '#F5A89A', glassLine: '#55595C',
    },
    CAT: {
      academic: '#F2D06B', career: '#8FD3CF', health: '#6FC7C2', personal: '#F5A89A',
      relationships: '#F2A7BC', money: '#D9D48A', religion: '#9DBFD3', other: '#ADB0B2',
    },
  },
};
// The colors of the image being drawn (set at the start of drawShareImage).
let { C, CAT } = THEMES.light;
// Each goal gets a marble, cycling through the month colors.
const MARBLES = ['#6AB0AF', '#F5A89A', '#F2D06B', '#3F8F8E', '#E8806E', '#E0B23E'];

// Fonts: our own first; Cairo covers Arabic letters and digits.
const HEADING = '"Space Grotesk Variable", "Cairo Variable", sans-serif';
const BODY = '"Inter Variable", "Cairo Variable", sans-serif';

// The canvas can only use a font once the browser has downloaded it.
export async function loadFonts() {
  await Promise.all([
    document.fonts.load(`700 80px ${HEADING}`, 'My goals أهدافي ٢٠٢٧'),
    document.fonts.load(`600 50px ${BODY}`, 'Read books اقرأ'),
    document.fonts.load(`500 34px ${BODY}`, 'Personal شخصي'),
  ]);
}

// Breaks text into lines that fit in maxWidth, at spaces.
function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// The jar logo from the header (drawn in a 28×36 box), scaled up.
function drawLogo(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = C.lid;
  ctx.beginPath(); ctx.roundRect(7, 1, 14, 5, 1.5); ctx.fill();
  // Path2D understands the same path language as SVG's d="..."
  const glass = new Path2D('M9,6 L9,9 C9,11 3,11.5 3,15 L3,31 Q3,34 6,34 L22,34 Q25,34 25,31 L25,15 C25,11.5 19,11 19,9 L19,6');
  ctx.fillStyle = '#FFFFFF'; ctx.fill(glass);
  ctx.strokeStyle = C.glassLine; ctx.lineWidth = 1.4; ctx.lineJoin = 'round'; ctx.stroke(glass);
  for (const [cx, cy, color] of [[9.5, 28.6, '#6AB0AF'], [16, 28.6, '#F5A89A'], [12.8, 23.2, '#F2D06B']]) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// theme: 'light' or 'dark'. goals: the ones ticked. total: how many goals you have, for the image
// shown when none are ticked ("I've set 4 goals for 2027…").
export function drawShareImage(canvas, goals, total = goals.length, theme = 'light') {
  ({ C, CAT } = THEMES[theme] || THEMES.light);
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  const rtl = getLang() === 'ar';

  // In Arabic everything starts from the right edge.
  const MARGIN = 96;
  const startX = (x) => (rtl ? WIDTH - x : x);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'start'; // "start" = left in English, right in Arabic
  ctx.textBaseline = 'alphabetic';

  // Background
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Logo and title
  const logoScale = 4.4;
  drawLogo(ctx, rtl ? WIDTH - MARGIN - 28 * logoScale : MARGIN, 80, logoScale);
  ctx.fillStyle = C.text;
  ctx.font = `700 100px ${HEADING}`;
  ctx.fillText(t('imageTitle', num(YEAR)), startX(MARGIN), 365);

  // The hashtag, under the title. Always written left to right.
  ctx.save();
  ctx.direction = 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.font = `700 44px ${HEADING}`;
  ctx.fillStyle = C.accent;
  ctx.fillText(HASHTAG, rtl ? WIDTH - MARGIN : MARGIN, 440);
  ctx.restore();

  // Footer: "Then what? · for the other 364 days", and the web address
  const footerY = HEIGHT - 92;
  ctx.strokeStyle = C.border; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(MARGIN, footerY - 70); ctx.lineTo(WIDTH - MARGIN, footerY - 70); ctx.stroke();
  ctx.font = `700 38px ${HEADING}`;
  ctx.fillStyle = C.text;
  const name = t('appName');
  ctx.fillText(name, startX(MARGIN), footerY - 22);
  const nameWidth = ctx.measureText(name).width;
  ctx.font = `400 32px ${BODY}`;
  ctx.fillStyle = C.soft;
  ctx.fillText(`  ·  ${t('imageFooter')}`, startX(MARGIN + nameWidth), footerY - 22);

  // Underneath: where to find the app. A web address always reads left to
  // right, even in Arabic, so it's drawn that way on its own.
  // "Share yours: thenwhat.web.app"
  ctx.font = `400 30px ${BODY}`;
  ctx.fillStyle = C.soft;
  const invite = `${t('shareYours')} `;
  ctx.fillText(invite, startX(MARGIN), footerY + 30);
  const inviteWidth = ctx.measureText(invite).width;
  ctx.save();
  ctx.direction = 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.font = `600 30px ${BODY}`;
  ctx.fillStyle = C.text;
  ctx.fillText(SITE, rtl ? WIDTH - MARGIN - inviteWidth : MARGIN + inviteWidth, footerY + 30);
  ctx.restore();

  // The goals: as big as fits between the title and the footer (up to 64px),
  // starting right under the title.
  const top = 500;
  const bottom = footerY - 120;
  const textX = MARGIN + 64;         // room for the marble
  const textWidth = WIDTH - MARGIN - textX;

  // Nothing ticked: say how many goals there are, but not what they are.
  if (!goals.length) {
    const textWidthAll = WIDTH - MARGIN * 2;
    ctx.fillStyle = C.text;
    ctx.font = `700 76px ${HEADING}`;
    const lines = wrap(ctx, t('secretTitle', total, num(YEAR)), textWidthAll);
    let y = top + 120;
    lines.forEach((line) => { ctx.fillText(line, startX(MARGIN), y); y += 92; });
    ctx.fillStyle = C.soft;
    ctx.font = `400 48px ${BODY}`;
    wrap(ctx, t('secretLine', total), textWidthAll).forEach((line) => { y += 20; ctx.fillText(line, startX(MARGIN), y); y += 40; });
    // a row of marbles, like a jar seen from the side
    y += 90;
    for (let i = 0; i < Math.min(total, 12); i++) {
      ctx.fillStyle = MARBLES[i % MARBLES.length];
      ctx.beginPath();
      ctx.arc(startX(MARGIN + 30 + i * 74), y, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  let size = 64;
  let layout;
  for (; size >= 26; size -= 2) {
    ctx.font = `600 ${size}px ${BODY}`;
    const gap = size * 0.75;
    let height = 0;
    layout = goals.map((g) => {
      ctx.font = `600 ${size}px ${BODY}`;
      const lines = wrap(ctx, g.title, textWidth);
      const h = lines.length * size * 1.2 + size * 0.75; // title lines + category line
      height += h + gap;
      return { goal: g, lines, h };
    });
    if (height - gap <= bottom - top) break;
  }

  const gap = size * 0.75;
  let y = top;

  layout.forEach((item, i) => {
    const lineH = size * 1.2;
    // marble
    ctx.fillStyle = MARBLES[i % MARBLES.length];
    ctx.beginPath();
    ctx.arc(startX(MARGIN + 18), y + size * 0.55, size * 0.3, 0, Math.PI * 2);
    ctx.fill();
    // title
    ctx.fillStyle = C.text;
    ctx.font = `600 ${size}px ${BODY}`;
    item.lines.forEach((line, k) => ctx.fillText(line, startX(textX), y + size * 0.9 + k * lineH));
    // category, in its color
    ctx.fillStyle = CAT[categorySlug(item.goal.category)];
    ctx.font = `500 ${Math.round(size * 0.62)}px ${BODY}`;
    ctx.fillText(categoryLabel(item.goal.category), startX(textX), y + item.lines.length * lineH + size * 0.6);
    y += item.h + gap;
  });
}
