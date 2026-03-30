/* ============================================================
   Adaptive Satellite Grid System — map.js 
   (Communicating with Flask Backend)
   ============================================================ */

'use strict';

const INDIA_CENTER = [20.5937, 78.9629];
const INIT_ZOOM = 5;
const MAX_ZOOM = 19;

const TIERS = {
  zoneA: { label: 'Zone A (Urban)', color: '#00ff00' },
  zoneB: { label: 'Zone B (Peri-urban)', color: '#00aaff' },
  zoneC: { label: 'Zone C (Rural)', color: '#ffd700' },
  zoneD: { label: 'Zone D (Uninhabited)', color: '#ff5500' },
};

const ESRI_SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

let map = null;
let activeMarker = null;
let activeGrid = null;
let isDemoMode = false;
let isQuerying = false;

function fmtCoord(v) { return v.toFixed(5); }

function drawGridCell(boundsData, color) {
  if (activeGrid) { map.removeLayer(activeGrid); activeGrid = null; }

  const bounds = [
    [boundsData.sw[0], boundsData.sw[1]],
    [boundsData.ne[0], boundsData.ne[1]]
  ];

  activeGrid = L.rectangle(bounds, { color, weight: 2, dashArray: '6 4', fillOpacity: 0.3 }).addTo(map);
  map.flyToBounds(activeGrid.getBounds(), { padding: [80, 80], maxZoom: MAX_ZOOM, duration: 1.2 });
}

function placeMarker(lat, lon) {
  if (activeMarker) { map.removeLayer(activeMarker); activeMarker = null; }
  const icon = L.divIcon({ className: '', html: '<div class="pulse-marker"></div>', iconSize: [14, 14], iconAnchor: [7, 7] });
  activeMarker = L.marker([lat, lon], { icon }).addTo(map);
}

function setStatus(msg, klass = '') {
  const el = document.getElementById('status-bar');
  el.textContent = msg; el.className = klass;
}

function updatePanel(data) {
  const tier = TIERS[data.tier];

  document.getElementById('coord-value').textContent = `${fmtCoord(data.cell.center[0])}, ${fmtCoord(data.cell.center[1])}`;
  document.getElementById('buildings-value').textContent = data.feature_count;
  document.getElementById('grid-value').textContent = `${data.grid_size_m}m × ${data.grid_size_m}m`;

  // Format to look like 474011 - BCDE
  const formattedPin = `${data.pincode} - ${data.grid_letters}`;
  document.getElementById('base26-value').textContent = formattedPin;

  const badge = document.getElementById('tier-badge');
  badge.className = `tier-badge ${data.tier}`;
  badge.style.color = tier.color;
  badge.style.borderColor = tier.color;
  badge.innerHTML = `<span class="tier-dot" style="background:${tier.color}"></span>${tier.label}`;

  setStatus(`Grid computed · ${data.location_name} · ${data.grid_size_m}m resolution`);
}

async function processCoordinates(lat, lon) {
  if (isQuerying) return;
  isQuerying = true;
  setStatus('Sending coordinates to Flask backend...', 'loading');

  placeMarker(lat, lon);

  // Reset UI
  document.getElementById('coord-value').textContent = `${fmtCoord(lat)}, ${fmtCoord(lon)}`;
  document.getElementById('buildings-value').textContent = '—';
  document.getElementById('grid-value').textContent = '—';
  document.getElementById('base26-value').textContent = '—';
  document.getElementById('tier-badge').innerHTML = '—';

  try {
    const response = await fetch('/api/encode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: lat, lon: lon, demo_mode: isDemoMode })
    });

    const data = await response.json();

    if (!response.ok || !data.found) {
      setStatus(data.error || 'Area outside known PIN code boundaries', '');
      isQuerying = false;
      return;
    }

    const color = TIERS[data.tier].color;
    drawGridCell(data.cell, color);
    updatePanel(data);

  } catch (err) {
    setStatus('Backend connection failed', '');
    console.error(err);
  }

  isQuerying = false;
}

// Map Click Handler
map?.on('click', (e) => processCoordinates(e.latlng.lat, e.latlng.lng));

// Search Box Handler
document.getElementById('search-btn')?.addEventListener('click', () => {
  const lat = parseFloat(document.getElementById('lat-input').value);
  const lon = parseFloat(document.getElementById('lon-input').value);
  if (!isNaN(lat) && !isNaN(lon)) processCoordinates(lat, lon);
});

function initDemoToggle() {
  const toggle = document.getElementById('demo-toggle');
  toggle.addEventListener('change', () => {
    isDemoMode = toggle.checked;
    setStatus(isDemoMode ? '⚡ Demo Mode active — random density' : 'Click map or search coordinates');
  });
}

window.addEventListener('DOMContentLoaded', () => {
  map = L.map('map', { center: INDIA_CENTER, zoom: INIT_ZOOM, zoomControl: false });
  L.tileLayer(ESRI_SATELLITE, { maxZoom: MAX_ZOOM, attribution: 'Tiles © Esri' }).addTo(map);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  map.on('click', (e) => processCoordinates(e.latlng.lat, e.latlng.lng));
  initDemoToggle();
});