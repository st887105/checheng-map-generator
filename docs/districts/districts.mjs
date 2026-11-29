const byId = id => document.getElementById(id);
const areaSelect = byId('region');
const schoolSelect = byId('school');
const fitSelect = byId('fit-set');
const modeButtons = byId('variants');

function option(label, value) {
  const item = document.createElement('option');
  item.textContent = label;
  item.value = value;
  return item;
}

function preview(id, src, alt) {
  const image = byId(id);
  image.src = src;
  image.alt = alt;
  image.hidden = false;
}

function start(settings) {
  let mode = 'designed';
  areaSelect.replaceChildren(...settings.regions.map(region => option(region.name, region.id)));
  fitSelect.replaceChildren(...settings.fitSets.map(pair => option(pair.name, pair.id)));
  areaSelect.disabled = false;
  fitSelect.disabled = false;
  for (const variant of settings.variants) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = variant.label;
    button.dataset.mode = variant.id;
    button.addEventListener('click', () => {
      mode = variant.id;
      showMap();
    });
    modeButtons.append(button);
  }

  function showMap() {
    const area = settings.regions.find(region => region.id === areaSelect.value);
    const variant = settings.variants.find(item => item.id === mode);
    const school = area.schools.find(item => item.name === schoolSelect.value);
    const previewFile = (mode === 'school' && school?.preview) || area.previews[mode];
    const title = area.name + '・' + variant.label;
    for (const button of modeButtons.children) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    byId('school-panel').hidden = mode !== 'school';
    byId('school-location').textContent = school?.boundaryRelation === 'outside'
      ? school.name + '位於' + (settings.contextRegions.find(region => region.id === school.administrativeCode)?.properties.name ?? '相鄰行政區') + '，符號依校址標示。'
      : (school ? school.name + ' · ' + school.address : '這個行政區尚未設定學校。');
    byId('description').textContent = variant.description;
    byId('neighbors').textContent = '共界鄰近地區　' + area.neighbors.map(item => item.name).join('、');
    byId('preview-caption').textContent = title;
    preview('map-preview', previewFile, title);
    const save = byId('save-preview');
    save.href = previewFile;
    save.hidden = false;
    const standalone = byId('save-standalone');
    standalone.hidden = !area.standalone;
    if (area.standalone) standalone.href = area.standalone.url;
    byId('standalone-size').textContent = area.standalone
      ? '單件地圖 ' + area.standalone.sizeMm.join(' × ') + ' mm · 附吊孔'
      : '';
  }

  function changeArea() {
    const area = settings.regions.find(region => region.id === areaSelect.value);
    schoolSelect.replaceChildren(...area.schools.map(item => option(item.name, item.name)));
    schoolSelect.disabled = area.schools.length === 0;
    showMap();
  }

  function showPair() {
    const pair = settings.fitSets.find(item => item.id === fitSelect.value);
    preview('fit-preview', pair.preview, pair.name + '同尺度相鄰拼接圖');
    byId('fit-size').textContent = '合排外框約 ' + pair.pairSizeMm.join(' × ') + ' mm';
    byId('fit-downloads').replaceChildren(...pair.downloads.map(part => {
      const link = document.createElement('a');
      link.className = 'button';
      link.href = part.url;
      link.download = '';
      link.textContent = '下載' + part.name + '底板 STL';
      link.title = part.sizeMm.join(' × ') + ' mm';
      return link;
    }));
  }

  areaSelect.addEventListener('change', changeArea);
  schoolSelect.addEventListener('change', showMap);
  fitSelect.addEventListener('change', showPair);
  changeArea();
  showPair();
  byId('status').textContent = '';
}

try {
  const response = await fetch('./district-templates.json');
  if (!response.ok) throw new Error('Unable to load map template settings');
  start(await response.json());
} catch (error) {
  console.error(error);
  byId('status').textContent = '版型載入失敗。請重新整理，或稍後再試。';
}
