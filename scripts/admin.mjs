// PMO 아카이브 편집기 — 내 PC에서만 열리는 편집 화면 (http://localhost:4400)
// 실행: npm run admin  (또는 편집기.bat 더블클릭)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const PRODUCTS = path.join(ROOT, 'data', 'products.json');
const PARTNERS = path.join(ROOT, 'data', 'partners.json');
const PAGE = path.join(ROOT, 'scripts', 'admin.html');
const PORT = 4400;
const CATS = ['outer', 'shirts', 'pants', 'shoes', 'cap', 'accessory'];

// --lan: 같은 와이파이의 폰·다른 기기에서도 접속 가능. 이 PC 밖에서 들어오면 열쇠(.admin-key)가 있어야 한다.
const LAN = process.argv.includes('--lan');
const KEYFILE = path.join(ROOT, '.admin-key');
if (!fs.existsSync(KEYFILE)) fs.writeFileSync(KEYFILE, crypto.randomBytes(12).toString('base64url'));
const KEY = fs.readFileSync(KEYFILE, 'utf8').trim();
const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const lanUrls = () => Object.values(os.networkInterfaces()).flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\./.test(n.address))
  .map((n) => `http://${n.address}:${PORT}/?key=${KEY}`);
const cookieKey = (req) => (/(?:^|;\s*)pmo_key=([^;]+)/.exec(req.headers.cookie || '') || [])[1];

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const load = () => readJson(PRODUCTS);

function sortProducts(P) {
  P.sort((a, b) =>
    b.year - a.year ||
    (a.date ? (b.date ? b.date.localeCompare(a.date) : -1) : b.date ? 1 : 0) ||
    CATS.indexOf(a.category) - CATS.indexOf(b.category) ||
    a.id.localeCompare(b.id));
  return P;
}

function save(P) {
  sortProducts(P);
  fs.writeFileSync(PRODUCTS, JSON.stringify(P, null, 2) + '\n');
  // README 숫자 줄 갱신
  const rm = path.join(ROOT, 'README.md');
  if (fs.existsSync(rm)) {
    const imgs = P.reduce((s, p) => s + p.images.length, 0);
    const t = fs.readFileSync(rm, 'utf8');
    const n = t.replace(/\d+종, 이미지 [\d,]+장/, `${P.length}종, 이미지 ${imgs.toLocaleString('en-US')}장`);
    if (n !== t) fs.writeFileSync(rm, n);
  }
}

// 필드 순서를 고정한 제품 객체
function clean(p) {
  const o = { id: p.id, year: Number(p.year) };
  if (p.date) o.date = p.date;
  o.category = p.category;
  if (p.partner) o.partner = p.partner;
  o.title = String(p.title || '').trim();
  o.caption = String(p.caption || '');
  o.images = (p.images || []).filter((s) => typeof s === 'string' && s.startsWith('assets/archive/'));
  return o;
}

function validate(p) {
  if (!/^\d{4}_[a-z]+_[a-z0-9-]+$/.test(p.id)) return 'id 형식이 잘못됐습니다';
  if (!(p.year >= 2015 && p.year <= 2100)) return '연도가 잘못됐습니다';
  if (p.date && !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return '날짜는 2026-12-11 형식이어야 합니다';
  if (!CATS.includes(p.category)) return '분류가 잘못됐습니다';
  if (!p.title) return '제품명이 비었습니다';
  return null;
}

const slugify = (t) => t.toLowerCase().replace(/pmo®?|peaceminusone|®|➖/gi, ' ').replace(/#(\d+)/g, '$1').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';

const imgFile = (rel) => {
  const f = path.normalize(path.join(PUBLIC, rel));
  return f.startsWith(path.join(PUBLIC, 'assets', 'archive') + path.sep) ? f : null;
};

// 다른 제품이 쓰지 않는 이미지 파일만 지운다
function dropFiles(paths, P) {
  const used = new Set(P.flatMap((p) => p.images));
  for (const rel of paths) {
    if (used.has(rel)) continue;
    const f = imgFile(rel);
    if (f && fs.existsSync(f)) fs.unlinkSync(f);
  }
}

// 제품 말고 사이트의 나머지 데이터
const COLLS = {
  partners: path.join(ROOT, 'data', 'partners.json'),
  timeline: path.join(ROOT, 'data', 'timeline.json'),
  exhibitions: path.join(ROOT, 'data', 'exhibitions.json'),
  site: path.join(ROOT, 'data', 'site.json'),
};
const MEDIA = path.join(ROOT, 'data', 'exhibition-media.json');
const UPLOAD_DIRS = ['archive', 'exhibitions', 'chapters'];
const TRACKED = ['data/products.json', 'data/partners.json', 'data/timeline.json', 'data/exhibitions.json', 'data/exhibition-media.json', 'data/site.json', 'public/assets/archive', 'public/assets/exhibitions', 'public/assets/chapters', 'README.md'];

function checkColl(name, data) {
  if (name === 'site') return data && typeof data === 'object' && !Array.isArray(data) ? null : '형식 오류';
  if (!Array.isArray(data)) return '형식 오류';
  if (name === 'partners') {
    const seen = new Set();
    for (const x of data) {
      if (!/^[a-z0-9-]+$/.test(x.slug || '')) return `주소 이름은 영문 소문자·숫자·하이픈만 됩니다: ${x.slug || '(비어 있음)'}`;
      if (seen.has(x.slug)) return `주소 이름이 겹칩니다: ${x.slug}`;
      if (!x.name) return '이름이 비어 있는 협업이 있습니다';
      seen.add(x.slug);
    }
  }
  if (name === 'exhibitions') {
    const seen = new Set();
    for (const x of data) {
      if (!/^[a-z0-9-]+$/.test(x.id || '')) return `ID는 영문 소문자·숫자·하이픈만 됩니다: ${x.id || '(비어 있음)'}`;
      if (seen.has(x.id)) return `ID가 겹칩니다: ${x.id}`;
      if (x.date && !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return `날짜 형식 오류: ${x.title}`;
      seen.add(x.id);
    }
  }
  return null;
}

const run = (cmd, args) => new Promise((res) => execFile(cmd, args, { cwd: ROOT, windowsHide: true }, (err, out, errOut) => res({ ok: !err, out: (out || '') + (errOut || '') })));

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const send = (res, code, data, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
};

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = decodeURIComponent(url.pathname);

    // 이 PC가 아닌 곳에서 오면 열쇠 확인
    if (!isLocal(req)) {
      if (url.searchParams.get('key') === KEY) {
        res.writeHead(302, { 'Set-Cookie': `pmo_key=${KEY}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict`, Location: '/' });
        return res.end();
      }
      if (cookieKey(req) !== KEY) return send(res, 401, '<meta name="viewport" content="width=device-width"><p style="font:16px sans-serif;padding:24px">PC 편집기 화면의 「폰에서 열기」 주소로 들어와 주세요.</p>', 'text/html; charset=utf-8');
    }

    if (req.method === 'GET' && p === '/') return send(res, 200, fs.readFileSync(PAGE, 'utf8'), 'text/html; charset=utf-8');

    if (req.method === 'GET' && p.startsWith('/assets/')) {
      const f = path.normalize(path.join(PUBLIC, p));
      if (!f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f)) return send(res, 404, 'not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      return fs.createReadStream(f).pipe(res);
    }

    if (req.method === 'GET' && p === '/api/data') {
      const partners = fs.existsSync(PARTNERS) ? readJson(PARTNERS).map((x) => ({ slug: x.slug, name: x.name })) : [];
      return send(res, 200, { products: load(), partners, categories: CATS, phone: LAN && isLocal(req) ? lanUrls() : [] });
    }

    // 제품 저장 (수정/새로 만들기)
    if (req.method === 'POST' && p === '/api/save') {
      const { product, isNew } = await body(req);
      const P = load();
      const item = clean(product);
      if (isNew) {
        let id = `${item.year}_${item.category}_${slugify(item.title)}`;
        let k = 2;
        while (P.some((x) => x.id === id)) id = `${item.year}_${item.category}_${slugify(item.title)}-${k++}`;
        item.id = id;
      }
      const err = validate(item);
      if (err) return send(res, 400, { error: err });
      const i = P.findIndex((x) => x.id === item.id);
      if (isNew) P.push(item);
      else if (i < 0) return send(res, 404, { error: '제품을 찾을 수 없습니다' });
      else {
        const removed = P[i].images.filter((s) => !item.images.includes(s));
        P[i] = item;
        dropFiles(removed, P);
      }
      save(P);
      return send(res, 200, { product: item });
    }

    // 제품 삭제
    if (req.method === 'POST' && p === '/api/delete') {
      const { id } = await body(req);
      const P = load();
      const i = P.findIndex((x) => x.id === id);
      if (i < 0) return send(res, 404, { error: '제품을 찾을 수 없습니다' });
      const [gone] = P.splice(i, 1);
      dropFiles(gone.images, P);
      save(P);
      return send(res, 200, { ok: true });
    }

    // 사진 추가: 1080px JPG로 변환해 저장하고 제품 맨 뒤에 붙인다
    if (req.method === 'POST' && p === '/api/upload') {
      const { id, dataUrl } = await body(req);
      const P = load();
      const item = P.find((x) => x.id === id);
      if (!item) return send(res, 404, { error: '먼저 제품을 저장해 주세요' });
      const buf = Buffer.from(String(dataUrl).replace(/^data:[^,]+,/, ''), 'base64');
      const { default: sharp } = await import('sharp');
      let rel = `assets/archive/${id}.jpg`;
      for (let n = 2; fs.existsSync(path.join(PUBLIC, rel)) || item.images.includes(rel); n++) rel = `assets/archive/${id}_${n}.jpg`;
      await sharp(buf).rotate().resize({ width: 1080, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 85, mozjpeg: true }).toFile(path.join(PUBLIC, rel));
      item.images.push(rel);
      save(P);
      return send(res, 200, { image: rel });
    }

    // 협업·타임라인·전시·페이지 문구
    const cm = /^\/api\/coll\/(\w+)$/.exec(p);
    if (cm && COLLS[cm[1]]) {
      const name = cm[1], file = COLLS[name];
      if (req.method === 'GET') return send(res, 200, readJson(file));
      if (req.method === 'POST') {
        const { data } = await body(req);
        const err = checkColl(name, data);
        if (err) return send(res, 400, { error: err });
        if (name === 'exhibitions') {
          // 뺀 전시 사진은 파일과 크기 기록도 지운다
          const before = readJson(file).flatMap((e) => e.images || []);
          const after = new Set(data.flatMap((e) => e.images || []));
          const media = fs.existsSync(MEDIA) ? readJson(MEDIA) : {};
          for (const rel of before) {
            if (after.has(rel)) continue;
            const f = path.normalize(path.join(PUBLIC, rel));
            if (f.startsWith(path.join(PUBLIC, 'assets', 'exhibitions') + path.sep) && fs.existsSync(f)) fs.unlinkSync(f);
            delete media[rel.split('/').pop()];
          }
          fs.writeFileSync(MEDIA, JSON.stringify(media, null, 2) + '\n');
        }
        fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
        return send(res, 200, { ok: true });
      }
    }

    // 협업 대표 사진·타임라인·전시 사진 올리기
    if (req.method === 'POST' && p === '/api/upload-file') {
      const { dir, name, dataUrl } = await body(req);
      if (!UPLOAD_DIRS.includes(dir)) return send(res, 400, { error: '올릴 수 없는 위치입니다' });
      const stem = String(name || 'image').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'image';
      const folder = path.join(PUBLIC, 'assets', dir);
      fs.mkdirSync(folder, { recursive: true });
      let file = `${stem}.jpg`;
      for (let n = 2; fs.existsSync(path.join(folder, file)); n++) file = `${stem}_${n}.jpg`;
      const { default: sharp } = await import('sharp');
      const buf = Buffer.from(String(dataUrl).replace(/^data:[^,]+,/, ''), 'base64');
      const width = dir === 'archive' ? 1080 : 2000;
      const info = await sharp(buf).rotate().resize({ width, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 85, mozjpeg: true }).toFile(path.join(folder, file));
      if (dir === 'exhibitions') {
        const media = fs.existsSync(MEDIA) ? readJson(MEDIA) : {};
        media[file] = { w: info.width, h: info.height };
        fs.writeFileSync(MEDIA, JSON.stringify(media, null, 2) + '\n');
      }
      return send(res, 200, { image: `assets/${dir}/${file}` });
    }

    // 변경 사항 확인
    if (req.method === 'GET' && p === '/api/status') {
      // 내용이 실제로 바뀐 파일만 센다 (줄바꿈 문자만 다른 건 제외)
      const a = await run('git', ['diff', '--name-only', 'HEAD', '--', ...TRACKED]);
      const b = await run('git', ['ls-files', '--others', '--exclude-standard', '--', ...TRACKED]);
      const lines = [...new Set((a.out + '\n' + b.out).split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('warning:')))];
      return send(res, 200, { changed: lines.length });
    }

    // 사이트에 올리기: 커밋 → 최신 내용 받기 → 푸시
    if (req.method === 'POST' && p === '/api/publish') {
      const { message, paths } = await body(req);
      // 추가로 올릴 소스 파일 (src/ 또는 scripts/ 아래 파일만 허용)
      const extra = (Array.isArray(paths) ? paths : []).filter((f) => typeof f === 'string' && /^(src|scripts)\/[\w\-./\[\]]+$/.test(f) && !f.includes('..'));
      const log = [];
      const step = async (args) => { const r = await run('git', args); log.push(`$ git ${args.join(' ')}\n${r.out}`); return r.ok; };
      await step(['add', '-A', '--', ...TRACKED, ...extra]);
      const msg = (message || '').trim() || '편집기에서 수정';
      if (!(await step(['commit', '-m', msg]))) return send(res, 200, { ok: false, log: log.join('\n') + '\n(올릴 변경 사항이 없습니다)' });
      if (!(await step(['pull', '--rebase', '--autostash']))) return send(res, 200, { ok: false, log: log.join('\n') });
      const ok = await step(['push']);
      return send(res, 200, { ok, log: log.join('\n') });
    }

    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e && e.message || e) });
  }
});

server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`PMO 편집기: http://localhost:${PORT}`);
  if (LAN) console.log(`폰 접속 주소는 PC 편집기 화면의 「폰에서 열기」 버튼에 있습니다 (${lanUrls().length}개)`);
});
