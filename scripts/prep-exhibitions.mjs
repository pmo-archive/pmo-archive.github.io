/**
 * 전시 이미지 전처리기.
 *
 * 1) 인스타그램식 레터박스/필러박스(단색 여백)를 보수적으로 잘라낸다.
 * 2) 과대한 원본을 적정 해상도로 줄인다.
 * 3) 최종 픽셀 크기를 data/exhibition-media.json 에 기록한다.
 *    (페이지가 width/height를 박아 CLS·레이아웃 붕괴를 막는 데 쓴다)
 *
 * 보수적 규칙 — 작품의 흰 배경을 여백으로 오인해 잘라내지 않기 위해:
 *  - 위/아래 또는 좌/우가 "쌍으로, 비슷한 두께"일 때만 그 축을 자른다.
 *    (인스타 패딩은 항상 가운데 정렬 = 대칭)
 *  - 네 변이 제각각인 경우는 작품 배경으로 보고 건드리지 않는다.
 *  - 아주 얇은 테두리(<=1.5%)는 축과 무관하게 정리한다.
 *
 * 멱등(idempotent): 이미 정리된 이미지를 다시 돌려도 변화 없음.
 * 원본은 git에 있으므로 되돌리려면 `git checkout -- public/assets/exhibitions`.
 *
 * 사용: npm run prep:exh        (미리보기: npm run prep:exh -- --dry)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(root, 'public', 'assets', 'exhibitions');
const OUT = path.join(root, 'data', 'exhibition-media.json');

const DRY = process.argv.includes('--dry');

const MAX_EDGE = 2000;      // 이보다 긴 변은 축소
const TOL = 6;              // 한 줄이 "단색"으로 인정되는 채널 편차
const WHITE = 246;          // 이 이상이면 흰 여백
const BLACK = 10;           // 이 이하면 검은 여백
const MAX_SIDE_RATIO = 0.45; // 한 변에서 잘라낼 수 있는 최대 비율
const THIN = 0.015;         // 축과 무관하게 정리하는 얇은 테두리 비율
const MIN_EDGE = 200;       // 잘라낸 뒤 최소 크기

/**
 * 대칭 규칙만으로는 못 잡지만, 눈으로 확인해 '진짜 여백'이라고 판정한 파일들.
 * (한쪽에만 붙은 인스타 패딩 — 작품 배경이 아니다)
 * 여기 없는 파일은 절대 비대칭 여백을 잘라내지 않는다.
 */
const FORCE_TRIM = new Set([
  '2015_beyond-the-stage_01.jpg', // 아래쪽 흰 띠
  '2015_beyond-the-stage_13.jpg', // 오른쪽 흰 띠
]);

/** 한 줄(가로 또는 세로)이 단색 여백인지 판정 → 'W' | 'K' | null */
function bandKind(data, w, ch, coords) {
  let mn = [255, 255, 255];
  let mx = [0, 0, 0];
  for (const [x, y] of coords) {
    const o = (y * w + x) * ch;
    for (let c = 0; c < 3; c++) {
      const v = data[o + c];
      if (v < mn[c]) mn[c] = v;
      if (v > mx[c]) mx[c] = v;
    }
  }
  for (let c = 0; c < 3; c++) if (mx[c] - mn[c] > TOL) return null;
  const avg = (mn[0] + mx[0] + mn[1] + mx[1] + mn[2] + mx[2]) / 6;
  if (avg >= WHITE) return 'W';
  if (avg <= BLACK) return 'K';
  return null;
}

function measure(data, w, h, ch) {
  const rowAt = (y) => {
    const cs = [];
    for (let x = 0; x < w; x++) cs.push([x, y]);
    return bandKind(data, w, ch, cs);
  };
  const colAt = (x) => {
    const cs = [];
    for (let y = 0; y < h; y++) cs.push([x, y]);
    return bandKind(data, w, ch, cs);
  };
  const limH = Math.floor(h * MAX_SIDE_RATIO);
  const limW = Math.floor(w * MAX_SIDE_RATIO);
  let top = 0, bot = 0, left = 0, right = 0;
  while (top < limH && rowAt(top)) top++;
  while (bot < limH && rowAt(h - 1 - bot)) bot++;
  while (left < limW && colAt(left)) left++;
  while (right < limW && colAt(w - 1 - right)) right++;
  return { top, bot, left, right };
}

/** 검은 바탕 공지 그래픽 — 여백이 디자인의 일부라 자르지 않는다 */
const NO_TRIM = new Set([
  '2018_jeju-popup_02.jpg',
]);

/** 대칭인 축만 채택 + 얇은 테두리는 항상 채택 (FORCE_TRIM 파일은 측정값 그대로) */
function decide(m, w, h, file) {
  if (NO_TRIM.has(file)) return { top: 0, bot: 0, left: 0, right: 0 };
  if (FORCE_TRIM.has(file)) {
    const t = { top: m.top, bot: m.bot, left: m.left, right: m.right };
    if (h - t.top - t.bot < MIN_EDGE) { t.top = 0; t.bot = 0; }
    if (w - t.left - t.right < MIN_EDGE) { t.left = 0; t.right = 0; }
    return t;
  }
  const sym = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(4, 0.15 * Math.max(a, b));
  const thinH = Math.max(2, Math.round(h * THIN));
  const thinW = Math.max(2, Math.round(w * THIN));

  let top = 0, bot = 0, left = 0, right = 0;
  if (sym(m.top, m.bot)) { top = m.top; bot = m.bot; }
  else { if (m.top <= thinH) top = m.top; if (m.bot <= thinH) bot = m.bot; }
  if (sym(m.left, m.right)) { left = m.left; right = m.right; }
  else { if (m.left <= thinW) left = m.left; if (m.right <= thinW) right = m.right; }

  // 1~2px는 JPEG 재인코딩 잔상이라 무시한다 (재실행 시 무한 미세보정 방지)
  const floor = (v) => (v < 3 ? 0 : v);
  top = floor(top); bot = floor(bot); left = floor(left); right = floor(right);

  if (h - top - bot < MIN_EDGE) { top = 0; bot = 0; }
  if (w - left - right < MIN_EDGE) { left = 0; right = 0; }
  return { top, bot, left, right };
}

const files = fs.readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const media = {};
let trimmed = 0, resized = 0, skipped = 0;

for (const f of files) {
  const p = path.join(DIR, f);
  const src = fs.readFileSync(p); // 윈도우 파일 잠금 회피: 버퍼로 읽고 나서 같은 경로에 쓴다
  const meta = await sharp(src).metadata();
  const { width: W, height: H } = meta;

  const raw = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ch = raw.info.channels;
  const m = measure(raw.data, raw.info.width, raw.info.height, ch);
  const d = decide(m, W, H, f);

  const cw = W - d.left - d.right;
  const chh = H - d.top - d.bot;
  const willTrim = d.top || d.bot || d.left || d.right;
  const longest = Math.max(cw, chh);
  const willResize = longest > MAX_EDGE;

  if (!willTrim && !willResize) {
    media[f] = { w: W, h: H };
    skipped++;
    continue;
  }

  let pipe = sharp(src);
  if (willTrim) pipe = pipe.extract({ left: d.left, top: d.top, width: cw, height: chh });
  let fw = cw, fh = chh;
  if (willResize) {
    const k = MAX_EDGE / longest;
    fw = Math.round(cw * k);
    fh = Math.round(chh * k);
    pipe = pipe.resize(fw, fh, { fit: 'fill' });
  }

  const detail = [
    willTrim ? `trim T${d.top} B${d.bot} L${d.left} R${d.right}` : null,
    willResize ? `resize ${cw}x${chh}->${fw}x${fh}` : null,
  ].filter(Boolean).join(' · ');
  console.log(`${DRY ? '[dry] ' : ''}${f}  ${W}x${H}  ${detail}`);

  if (!DRY) {
    const buf = await pipe.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    fs.writeFileSync(p, buf);
  }
  media[f] = { w: fw, h: fh };
  if (willTrim) trimmed++;
  if (willResize) resized++;
}

if (!DRY) {
  fs.writeFileSync(OUT, JSON.stringify(media, null, 2) + '\n');
}
console.log(`\n${files.length} images · trimmed ${trimmed} · resized ${resized} · untouched ${skipped}`);
console.log(DRY ? 'dry run — 파일은 변경되지 않았다.' : `wrote ${path.relative(root, OUT)}`);
