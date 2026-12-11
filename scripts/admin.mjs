// PMO 아카이브 편집기 — 내 PC에서만 열리는 편집 화면 (http://localhost:4400)
// 실행: npm run admin  (또는 편집기.bat 더블클릭)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const PRODUCTS = path.join(ROOT, 'data', 'products.json');
const PARTNERS = path.join(ROOT, 'data', 'partners.json');
const PAGE = path.join(ROOT, 'scripts', 'admin.html');
const PORT = 4400;
const CATS = ['outer', 'shirts', 'pants', 'shoes', 'cap', 'accessory'];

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

    if (req.method === 'GET' && p === '/') return send(res, 200, fs.readFileSync(PAGE, 'utf8'), 'text/html; charset=utf-8');

    if (req.method === 'GET' && p.startsWith('/assets/')) {
      const f = path.normalize(path.join(PUBLIC, p));
      if (!f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f)) return send(res, 404, 'not found', 'text/plain');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      return fs.createReadStream(f).pipe(res);
    }

    if (req.method === 'GET' && p === '/api/data') {
      const partners = fs.existsSync(PARTNERS) ? readJson(PARTNERS).map((x) => ({ slug: x.slug, name: x.name })) : [];
      return send(res, 200, { products: load(), partners, categories: CATS });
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

    // 변경 사항 확인
    if (req.method === 'GET' && p === '/api/status') {
      const r = await run('git', ['status', '--porcelain', '--', 'data/products.json', 'public/assets/archive', 'README.md']);
      const lines = r.out.split('\n').filter(Boolean);
      return send(res, 200, { changed: lines.length });
    }

    // 사이트에 올리기: 커밋 → 최신 내용 받기 → 푸시
    if (req.method === 'POST' && p === '/api/publish') {
      const { message } = await body(req);
      const log = [];
      const step = async (args) => { const r = await run('git', args); log.push(`$ git ${args.join(' ')}\n${r.out}`); return r.ok; };
      await step(['add', '-A', '--', 'data/products.json', 'public/assets/archive', 'README.md']);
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

server.listen(PORT, '127.0.0.1', () => console.log(`PMO 편집기: http://localhost:${PORT}`));
