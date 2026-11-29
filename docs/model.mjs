export const COLORS = [
  {name: '黑色', hex: '#1D1D1D'},
  {name: '白色', hex: '#F8F8F8'},
  {name: '黃色', hex: '#F5C518'},
  {name: '綠色', hex: '#256344'},
];
export const PRESETS = [['車城', '徐吉德'], ['車城', '晴天'], ['恆春', '天晴']];
export const PROFILES = {'X2D-0.4': '0.08', 'X2D-0.2': '0.10', 'A1-0.4': '0.08', 'A1-0.2': '0.10'};

const caches = new Map();
export async function getAsset(path) {
  if (!caches.has(path)) {
    caches.set(path, fetch(new URL('./assets/' + path, import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error('無法載入 ' + path);
        return response;
      })
      .catch(error => {
        caches.delete(path);
        throw error;
      }));
  }
  return (await caches.get(path)).clone();
}
const jsonCache = new Map();
function jsonAsset(path) {
  if (!jsonCache.has(path)) {
    jsonCache.set(path, getAsset(path).then(response => response.json()).catch(error => {
      jsonCache.delete(path);
      throw error;
    }));
  }
  return jsonCache.get(path);
}

export function normalized(text) {
  return text.normalize('NFKC').trim().replace(/\s+/gu, ' ');
}

export async function makeLayout(raw, read = jsonAsset) {
  const values = raw.map(normalized);
  for (const [index, value] of values.entries()) {
    const label = index === 0 ? '名稱' : '姓名';
    if (!value) throw new Error('請輸入' + label);
    if (!/^[\p{Script=Han}A-Za-z0-9 ·-]+$/u.test(value)) {
      throw new Error(label + '請使用漢字、英文字母、數字、空格、中點或連字號');
    }
    const count = [...value.matchAll(/\p{Script=Han}/gu)].length;
    if ([...value].length + count > 12) {
      throw new Error(label + '最多 6 個漢字或 12 個英數字，混排時每個漢字算 2 格');
    }
  }
  const model = await read('preview.json');
  const pages = new Map();
  const needed = new Set(values.join('').replaceAll(' ', ''));
  await Promise.all([...new Set([...needed].map(character =>
    (character.codePointAt(0) >> 8).toString(16).padStart(2, '0')
  ))].map(async page => {
    pages.set(page, await read('fonts/' + page + '.json').catch(() => ({})));
  }));
  const lookup = character => pages.get((character.codePointAt(0) >> 8).toString(16).padStart(2, '0'))[character];
  const missing = [...needed].filter(character => !lookup(character));
  if (missing.length) throw new Error('目前字型字庫缺少「' + missing.join('、') + '」');

  const letters = values.flatMap((value, index) => {
    const [left, bottom, right, top] = model.layout[index];
    const line = [...value].map(character => ({
      character, glyph: character === ' ' ? null : lookup(character),
    }));
    const height = top - bottom;
    const gap = 0.48;
    const widths = line.map(({glyph}) => glyph ? glyph[0] * height : 1.95);
    const total = widths.reduce((sum, width) => sum + width, 0);
    const squeeze = Math.min(1.15, (right - left - gap * (line.length - 1)) / total);
    let cursor = left;
    return line.flatMap(({character, glyph}, i) => {
      const width = widths[i] * squeeze;
      const x = cursor;
      cursor += width + gap;
      if (!glyph) return [];
      const isPunctuation = character === '·' || character === '-';
      return [{
        glyph, x, y: bottom + (isPunctuation ? height * 0.45 : 0),
        width, height: height * (character === '·' ? 0.13 : character === '-' ? 0.15 : 1),
      }];
    });
  });
  return {model, letters, values};
}

const point = (letter, x, y) => [
  letter.x + x * letter.width / 1000,
  letter.y + y * letter.height / 1000,
];
export function engravingPath(letters) {
  return letters.flatMap(letter => letter.glyph[1].map(ring => 'M' + ring.map(([x, y]) => {
    const [px, py] = point(letter, x, y);
    return px.toFixed(3) + ',' + (-py).toFixed(3);
  }).join(' ') + 'Z')).join('');
}

function engravingMesh(letters) {
  const vertices = [];
  const triangles = [];
  for (const letter of letters) {
    const [, , points, faces] = letter.glyph;
    const offset = vertices.length;
    for (let i = 0; i < points.length; i += 3) {
      const [x, y] = point(letter, points[i], points[i + 1]);
      const z = points[i + 2] ? 4.76 : 4.4;
      vertices.push(`<vertex x="${x.toFixed(6)}" y="${y.toFixed(6)}" z="${z}" />`);
    }
    for (let i = 0; i < faces.length; i += 3) {
      triangles.push(`<triangle v1="${offset + faces[i]}" v2="${offset + faces[i + 1]}" v3="${offset + faces[i + 2]}" />`);
    }
  }
  return {vertices: vertices.join(''), triangles: triangles.join(''), count: triangles.length};
}

export async function createMap(layout, profile, read = jsonAsset) {
  if (!Object.hasOwn(PROFILES, profile)) throw new Error('未支援的機型或噴嘴');
  const [template, settings] = await Promise.all([read('template.json'), read('profiles/' + profile + '.json')]);
  const mesh = engravingMesh(layout.letters);
  const uuid = index => '3c3ec206-204b-4387-b011-17ff2b4e0a0' + index;
  const files = {...template};
  const external = '3D/Objects/keychain.model';
  files[external] = files[external].replace('</resources>', `<object id="6" type="model" p:UUID="${uuid(1)}"><mesh>
    <vertices>${mesh.vertices}</vertices><triangles>${mesh.triangles}</triangles></mesh></object></resources>`);
  const main = '3D/3dmodel.model';
  files[main] = files[main].replace('</components>', `<component p:path="/${external}" objectid="6"
    p:UUID="${uuid(2)}" transform="1 0 0 0 1 0 0 0 1 0 0 0" /></components>`);
  const config = 'Metadata/model_settings.config';
  files[config] = files[config]
    .replace('value="Map"', `value="${layout.values.join(' | ')}"`)
    .replace(/face_count="(\d+)"/u, (_, count) => `face_count="${Number(count) + mesh.count}"`)
    .replace('</object>', `<part id="6" subtype="normal_part" uuid="${uuid(3)}">
      <metadata key="name" value="Personalized text" /><metadata key="extruder" value="2" />
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1" />
      <mesh_stat face_count="${mesh.count}" edges_fixed="0" degenerate_facets="0"
        facets_removed="0" facets_reversed="0" backwards_edges="0" /></part></object>`);
  files['Metadata/project_settings.config'] = JSON.stringify(settings);
  return zipFiles(files);
}

const crcTable = Uint32Array.from({length: 256}, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n >>> 0;
});
const encoder = new TextEncoder();
function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = (value >>> 8) ^ crcTable[(value ^ byte) & 0xff];
  return (value ^ 0xffffffff) >>> 0;
}

// 3MF uses standard ZIP entries. Use native raw deflate when available.
export async function zipFiles(entries) {
  const locals = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [name, contents] of Object.entries(entries)) {
    const file = encoder.encode(name);
    const data = typeof contents === 'string' ? encoder.encode(contents) : new Uint8Array(await new Blob([contents]).arrayBuffer());
    let compressed = data;
    let method = 0;
    if (typeof contents === 'string' && data.length > 128 && typeof CompressionStream === 'function') {
      try {
        const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        compressed = new Uint8Array(await new Response(stream).arrayBuffer());
        method = 8;
      } catch {
        compressed = data;
      }
    }
    const local = new DataView(new ArrayBuffer(30));
    const central = new DataView(new ArrayBuffer(46));
    local.setUint32(0, 0x04034b50, true);
    central.setUint32(0, 0x02014b50, true);
    local.setUint16(4, 20, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, method, true);
    local.setUint16(12, 0x5821, true);
    local.setUint32(14, crc32(data), true);
    local.setUint32(18, compressed.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, file.length, true);
    new Uint8Array(central.buffer, 8, 22).set(new Uint8Array(local.buffer, 6, 22));
    central.setUint32(42, offset, true);
    locals.push(local.buffer, file, compressed);
    directory.push(central.buffer, file);
    offset += 30 + file.length + compressed.length;
    directorySize += 46 + file.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, directory.length / 2, true);
  end.setUint16(10, directory.length / 2, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...locals, ...directory, end.buffer], {type: 'application/zip'});
}
