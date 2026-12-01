'use strict';

const el = id => document.getElementById(id);
const colours = {'IMD Goa': '#02766a', 'Goa WRD': '#2c5dab', CWC: '#984917'};
const goa = [[14.88, 73.68], [15.82, 74.34]];
const map = L.map('map', {scrollWheelZoom: false}).fitBounds(goa);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
const markers = L.layerGroup().addTo(map);
let records = [];
let visible = [];
let activeId;

function select(record, showDetails = false) {
  activeId = record.id;
  render();
  if (record.coords && !map.getBounds().pad(-0.15).contains(record.coords)) {
    map.panTo(record.coords);
  }
  if (showDetails && matchMedia('(max-width:850px)').matches) {
    el('details').scrollIntoView({block: 'nearest'});
  }
}

function renderMap() {
  markers.clearLayers();
  for (const record of visible) {
    if (!record.coords) continue;
    const active = record.id === activeId;
    const approximate = record.status === 'Historical approximate';
    const colour = colours[record.network];
    const icon = L.divIcon({
      className: 'station-marker',
      html: '<i style="--station:' + colour + '" class="' +
        (approximate ? 'approximate ' : '') + (active ? 'active' : '') + '"></i>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });
    const marker = L.marker(record.coords, {icon, title: record.name + ' · ' + record.network}).addTo(markers);
    marker.bindTooltip(record.name + ' · ' + record.network, {direction: 'top'});
    marker.on('click', () => select(record));
  }
}

function renderDetails() {
  const detail = el('details');
  detail.replaceChildren();
  const record = visible.find(item => item.id === activeId);
  if (!record) {
    detail.textContent = 'No station matches the current filters.';
    return;
  }
  function append(tag, value, className) {
    const item = document.createElement(tag);
    item.textContent = value;
    if (className) item.className = className;
    detail.appendChild(item);
    return item;
  }
  append('span', record.id + ' · ' + record.network, 'tag');
  append('h2', record.name);
  append('p', record.kind);
  const list = append('dl', '');
  const coords = record.coords?.map(n => n.toFixed(record.network === 'IMD Goa' ? 3 : 5)).join(', ');
  const fields = [
    ['District', record.district],
    ['Taluka', record.taluka],
    ['Location status', record.status],
    ['Coordinates', coords || 'Pending confirmation']
  ];
  if (record.reportedCoords) fields.push(['Archive coordinates in dispute', record.reportedCoords.join(', ')]);
  if (record.start) fields.push(['Dates in source', record.start + ' to ' + record.end]);
  for (const [label, value] of fields) {
    const term = document.createElement('dt');
    const definition = document.createElement('dd');
    term.textContent = label;
    definition.textContent = value;
    list.append(term, definition);
  }
  if (record.daily !== undefined) {
    const reading = append('div', '', 'reading');
    reading.innerHTML = '<strong>Bulletin snapshot · 1 Nov 2026</strong>' +
      '<p>24 hours to 08:30 IST · ' + record.daily.toFixed(1) + ' mm</p>' +
      '<p>Season total from 1 Oct · ' + record.seasonal.toFixed(1) + ' mm</p>';
  }
  append('p', record.note, 'note');
  append('a', 'Open rainfall source').href = record.source;
  if (record.coordinateSource) append('a', 'Open coordinate reference').href = record.coordinateSource;
}

function render() {
  renderMap();
  renderDetails();
  const body = el('rows');
  body.replaceChildren();
  for (const record of visible) {
    const row = body.insertRow();
    const active = record.id === activeId;
    row.classList.toggle('selected', active);
    row.insertCell().textContent = record.id;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = record.name;
    button.setAttribute('aria-pressed', String(active));
    button.onclick = () => {
      select(record, true);
      if (!matchMedia('(max-width:850px)').matches) {
        [...body.querySelectorAll('button')].find(item => item.getAttribute('aria-pressed') === 'true')?.focus({preventScroll: true});
      }
    };
    row.insertCell().appendChild(button);
    for (const value of [record.network, record.district, record.status]) row.insertCell().textContent = value;
  }
  const mapped = visible.filter(record => record.coords).length;
  el('result').textContent = visible.length + ' of ' + records.length + ' records shown · ' + mapped + ' mapped';
  el('download').disabled = visible.length === 0;
  el('fit').disabled = mapped === 0;
}

function filter() {
  const query = el('query').value.toLowerCase().trim();
  visible = records.filter(record =>
    (!el('network').value || record.network === el('network').value) &&
    (!el('district').value || record.district === el('district').value) &&
    [record.name, record.taluka, record.id].some(value => value.toLowerCase().includes(query)));
  const sort = el('sort').value;
  visible.sort((a, b) => {
    if (sort === 'north') return (b.coords?.[0] ?? -90) - (a.coords?.[0] ?? -90) || a.name.localeCompare(b.name);
    if (sort === 'network') return a.network.localeCompare(b.network) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
  if (!visible.some(record => record.id === activeId)) activeId = visible[0]?.id;
  render();
}

function fit() {
  const points = visible.filter(record => record.coords).map(record => record.coords);
  if (points.length) map.fitBounds(points, {padding: [25, 25], maxZoom: 13});
}

el('query').addEventListener('input', () => { filter(); fit(); });
for (const id of ['network', 'district']) el(id).addEventListener('change', () => { filter(); fit(); });
el('sort').addEventListener('change', filter);
el('fit').addEventListener('click', fit);
el('download').addEventListener('click', () => {
  const header = ['Atlas ID','Station','Network','District','Taluka','Series','Latitude','Longitude',
    'Location status','Disputed latitude','Disputed longitude','Start date','End date',
    'Rainfall source','Coordinate reference','Notes'];
  const rows = visible.map(r => [r.id,r.name,r.network,r.district,r.taluka,r.kind,
    r.coords?.[0],r.coords?.[1],r.status,r.reportedCoords?.[0],r.reportedCoords?.[1],r.start,r.end,r.source,r.coordinateSource,r.note]);
  const csv = [header, ...rows].map(row => row.map(value =>
    '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'goa-rain-gauge-register.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

fetch('stations.json').then(response => {
  if (!response.ok) throw new Error('Register unavailable');
  return response.json();
}).then(data => {
  records = data;
  activeId = records.find(record => record.name === 'Panaji')?.id;
  const counts = [[records.length, 'Records'], [records.filter(r => r.coords).length, 'Mapped'], [new Set(records.map(r => r.network)).size, 'Networks']];
  for (const [value, label] of counts) {
    const item = document.createElement('div');
    const number = document.createElement('strong');
    number.textContent = value;
    item.append(number, label);
    el('counts').append(item);
  }
  filter();
  fit();
}).catch(() => {
  el('result').textContent = 'The station register could not load. Reload the atlas to try again.';
  el('download').disabled = true;
  el('fit').disabled = true;
});
