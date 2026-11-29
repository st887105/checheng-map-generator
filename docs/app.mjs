import {GAS_URL} from './config.mjs';
import {COLORS, PRESETS, PROFILES, getAsset, makeLayout, engravingPath, createMap, zipFiles} from './model.mjs';

const byId = id => document.getElementById(id);
const fields = [byId('place'), byId('person')];
const presetBox = byId('presets');
const status = byId('status');
const button = byId('submit');
const map = byId('map');
const standFiles = {
  upper: 'Map_Cap_V51_A.stl',
  lower: 'Pedestal_V51.stl',
  adapter: 'MX_Adapter_V51_24p4_to_14p4.stl',
};
let revision = 0;
let previewTimer;
let working = false;
const currentText = () => fields.map(field => field.value);
const profile = () => byId('machine').value + '-' + byId('nozzle').value.split(' ')[0];
const picked = id => byId(id).checked;

function message(text, ready = false) {
  status.textContent = text;
  status.dataset.ready = String(ready);
}

function updateSettings() {
  byId('profile-note').textContent = 'PLA 預設 · 層高 ' + PROFILES[profile()] + ' mm';
  const upper = picked('upper');
  const lower = picked('lower');
  const stand = byId('stand-preview');
  byId('adapter-label').hidden = !lower;
  stand.hidden = !upper && !lower;
  if (!stand.hidden) {
    const image = stand.querySelector('img');
    image.src = './assets/stand/' + (upper && lower ? 'assembled' : upper ? 'upper' : 'lower') + '.png';
    image.alt = upper && lower ? 'V51 海浪上下座組合' : upper ? 'V51 海浪上座' : 'V51 海浪下座';
  }
  button.textContent = upper || lower ? '下載地圖與桌座 ZIP' : '下載地圖 3MF';
}
function paint(layout) {
  map.setAttribute('viewBox', layout.model.viewBox);
  const appendPath = (d, color) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', color);
    path.setAttribute('fill-rule', 'evenodd');
    return path;
  };
  map.replaceChildren(...layout.model.paths.map((d, index) => appendPath(d, COLORS[index].hex)),
    appendPath(engravingPath(layout.letters), COLORS[1].hex));
  byId('preview-name').textContent = layout.values.join('／');
}
function markPreset() {
  const label = currentText().join('／');
  for (const option of presetBox.children) option.setAttribute('aria-pressed', String(option.textContent === label));
}
function queuePreview(delay = 120) {
  markPreset();
  clearTimeout(previewTimer);
  const token = ++revision;
  previewTimer = setTimeout(async () => {
    try {
      const layout = await makeLayout(currentText());
      if (token !== revision) return;
      paint(layout);
      if (!working) message('');
    } catch (error) {
      if (token !== revision) return;
      message(error.message);
    }
  }, delay);
}
function addPresets(presets) {
  presetBox.replaceChildren(...presets.map(values => {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.textContent = values.join('／');
    choice.onclick = () => {
      fields.forEach((field, index) => { field.value = values[index]; });
      queuePreview(0);
    };
    return choice;
  }));
  markPreset();
}

byId('filaments').replaceChildren(...COLORS.map(({name, hex}, index) => {
  const item = document.createElement('li');
  const color = document.createElement('span');
  color.style.setProperty('--swatch', hex);
  item.append(color, '線材 ' + (index + 1) + ' ' + name);
  return item;
}));
for (const field of fields) { field.addEventListener('input', () => queuePreview()); field.setAttribute('aria-describedby','text-help'); }
for (const id of ['machine','nozzle','upper','lower','adapter']) byId(id).addEventListener('change', updateSettings);
byId('builder').addEventListener('submit', async event => {
  event.preventDefault();
  working = true;
  button.disabled = true;
  clearTimeout(previewTimer);
  const token = ++revision;
  const selectedProfile = profile();
  const extras = Object.keys(standFiles).filter(id => id === 'adapter' ? picked('lower') && picked(id) : picked(id));
  message('正在產生列印檔…', true);
  try {
    const layout = await makeLayout(currentText());
    if (token === revision) paint(layout);
    const project = await createMap(layout, selectedProfile);
    const name = layout.values.join('_') + '_' + selectedProfile + '_PLA';
    const parts = await Promise.all(extras.map(async key => {
      const file = standFiles[key];
      return [file, await (await getAsset('stand/' + file)).blob()];
    }));
    const artifact = parts.length ? await zipFiles(Object.fromEntries([[name + '.3mf', project], ...parts])) : project;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(artifact);
    link.download = name + (parts.length ? '.zip' : '.3mf');
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    message('列印檔已產生。請在切片時核對線材順序。', true);
  } catch (error) {
    message(error.message);
  } finally {
    working = false;
    button.disabled = false;
  }
});

addPresets(PRESETS);
updateSettings();
queuePreview(0);

// GAS publishes a public preset catalogue. The embedded defaults also work offline after assets are loaded.
if (/^https:\/\/script\.google\.com\/(?:macros|a\/macros\/[^/]+)\/s\/[\w-]+\/exec$/.test(GAS_URL)) {
  const url = new URL(GAS_URL);
  const callback = 'chechengPresetsV1';
  url.searchParams.set('callback', callback);
  const script = document.createElement('script');
  script.src = url;
  const clean = () => { script.remove(); delete window[callback]; };
  const pending = setTimeout(clean, 6500);
  script.onerror = () => { clearTimeout(pending); clean(); };
  window[callback] = async data => {
    clearTimeout(pending);
    clean();
    if (data?.version !== 1 || !Array.isArray(data.presets)) return;
    const valid = await Promise.all(data.presets.slice(0,12).map(async values => {
      if (!Array.isArray(values) || values.length !== 2 || !values.every(value => typeof value === 'string')) return null;
      return (await makeLayout(values).catch(() => null))?.values;
    }));
    if (data.presets.length === 0 || valid.some(Boolean)) addPresets(valid.filter(Boolean));
  };
  document.head.append(script);
}
