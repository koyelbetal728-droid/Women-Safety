'use strict';

// ── State ──
const G = {
  map: null,
  marker: null,
  trail: null,
  path: [],
  startTime: null,
  totalDist: 0,
  updates: 0,
  lastCoords: null,
  trackId: null,
  pollInterval: null,
};

let _toastTimer;
function toast(msg, type='info') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

function pad(n) { return n < 10 ? '0' + n : n; }
function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ':' + pad(s % 60);
}
function fmtDist(m) { return (m / 1000).toFixed(2); }

// ── MQTT Setup (free HiveMQ public broker, zero account needed) ──
const MQTT_BROKER = 'wss://broker.hivemq.com:8884/mqtt';
let mqttClient = null;
let mqttWasConnected = false; // track if we ever successfully connected
function mqttSubscribe(topic, onMessage) {
  try {
    mqttClient = mqtt.connect(MQTT_BROKER, {
      clientId: 'safeher_rx_' + Math.random().toString(36).slice(2),
      clean: true,
      reconnectPeriod: 5000
    });
    mqttClient.on('connect', () => {
      mqttWasConnected = true;
      mqttClient.subscribe(topic, { qos: 0 });
      setConnected(true);
      toast('📡 Live tracker connected! Waiting for updates…', 'info');
    });
    mqttClient.on('message', (t, msg) => {
      try { onMessage(JSON.parse(msg.toString())); } catch(e) {}
    });
    mqttClient.on('error', () => { if(mqttWasConnected) setConnected(false); });
    mqttClient.on('offline', () => { if(mqttWasConnected) setConnected(false); });
    mqttClient.on('reconnect', () => toast('🔄 Reconnecting to tracker…', 'info'));
  } catch(e) { if(mqttWasConnected) setConnected(false); }
}

// ── Init ──
window.addEventListener('load', () => {
  const params = new URLSearchParams(window.location.search);
  const lat = parseFloat(params.get('lat'));
  const lng = parseFloat(params.get('lng'));
  const trackId = params.get('trackId');

  if (!trackId || isNaN(lat) || isNaN(lng)) {
    document.getElementById('noLink').style.display = 'flex';
    document.getElementById('map').style.display = 'none';
    return;
  }

  G.trackId = trackId;
  G.startTime = Date.now(); // Duration = time since THIS page was opened (not trackId age)
  G.sessionId = trackId;   // keep original trackId for MQTT topic
  document.getElementById('noLink').style.display = 'none';
  document.getElementById('map').style.display = 'block';
  document.getElementById('sidebar').style.display = 'flex';

  initMap(lat, lng);
  setFirstFix(lat, lng);
  // Delay polling start so MQTT has 15s to connect first
  setTimeout(() => startPolling(trackId), 500);
});

function initMap(lat, lng) {
  G.map = L.map('map', { center: [lat, lng], zoom: 16, zoomControl: true });
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '©OpenStreetMap ©CARTO', subdomains: 'abcd', maxZoom: 19
  }).addTo(G.map);

  // Pulsing marker icon
  const ic = L.divIcon({
    html: `<div style="position:relative;">
      <div style="width:20px;height:20px;background:var(--teal,#00e5cc);border-radius:50%;border:3px solid #fff;box-shadow:0 0 16px #00e5cc;"></div>
      <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) scale(1);width:40px;height:40px;border-radius:50%;border:2px solid rgba(0,229,204,0.5);animation:ring 2s ease-out infinite;"></div>
    </div>
    <style>
      @keyframes ring {
        0%  { transform:translate(-50%,-50%) scale(0.5); opacity:1; }
        100%{ transform:translate(-50%,-50%) scale(2.5); opacity:0; }
      }
    </style>`,
    className: '', iconSize: [20, 20], iconAnchor: [10, 10]
  });

  G.marker = L.marker([lat, lng], { icon: ic }).addTo(G.map);
  G.marker.bindPopup(`<b style="color:#00e5cc;font-size:14px;">📡 Live Location</b><br><small style="opacity:.7">Updates every 10s</small>`).openPopup();

  // Trail polyline
  G.trail = L.polyline([[lat, lng]], {
    color: '#00e5cc', weight: 3, opacity: 0.7, dashArray: '6,4', lineCap: 'round'
  }).addTo(G.map);
}

function setFirstFix(lat, lng) {
  G.lastCoords = { lat, lng };
  G.path.push({ lat, lng, time: G.startTime || Date.now() });
  G.updates = 1;
  updateUI(lat, lng);
  setConnected(true);
}

function startPolling(trackId) {
  const topic = 'safeher/' + trackId + '/loc';

  // ── Priority 1: MQTT real-time subscription (cross-device, instant) ──
  mqttSubscribe(topic, data => {
    if (data && data.lat && data.lng) {
      if (Date.now() - (data.time || Date.now()) < 300000) { // accept if within 5 min
        moveTo(data.lat, data.lng, data.time || Date.now());
      }
    }
  });

  // ── Priority 2: localStorage fallback (same-device) ──
  // Wait 20s before starting stale checks (give MQTT time to connect)
  setTimeout(() => {
    G.pollInterval = setInterval(() => pollUpdate(trackId), 10000);
  }, 20000);
}

function pollUpdate(trackId) {
  // Fallback: read from localStorage (same browser/device)
  try {
    const raw = localStorage.getItem('safeher_live_track_' + trackId);
    if (raw) {
      const data = JSON.parse(raw);
      if (Date.now() - data.time < 300000) { // accept if within 5 minutes
        moveTo(data.lat, data.lng, data.time);
        return;
      }
    }
  } catch(e) {}

  // Only show stale warning after 5 minutes of no updates
  const lastTime = G.path.length ? G.path[G.path.length - 1].time : G.startTime;
  if (Date.now() - lastTime > 300000) { setConnected(false); }
}

function moveTo(lat, lng, time) {
  if (lat === G.lastCoords?.lat && lng === G.lastCoords?.lng) return; // No change

  const prev = G.lastCoords;
  G.lastCoords = { lat, lng };

  // Calc distance
  if (prev && G.map) {
    const d = L.latLng(prev.lat, prev.lng).distanceTo(L.latLng(lat, lng));
    G.totalDist += d;
  }

  G.path.push({ lat, lng, time: time || Date.now() });
  G.updates++;

  // Update marker & trail
  if (G.marker) G.marker.setLatLng([lat, lng]);
  if (G.trail) G.trail.addLatLng([lat, lng]);

  // Pan map
  G.map.panTo([lat, lng], { animate: true, duration: 1 });

  updateUI(lat, lng);
  setConnected(true);
  toast(`📡 Location updated: ${lat.toFixed(5)}, ${lng.toFixed(5)}`, 'info');
}

function updateUI(lat, lng) {
  document.getElementById('dispLat').textContent = lat.toFixed(6);
  document.getElementById('dispLng').textContent = lng.toFixed(6);

  const elapsed = G.startTime ? Date.now() - G.startTime : 0;
  document.getElementById('statDuration').textContent = fmtTime(elapsed);
  document.getElementById('statDist').textContent = fmtDist(G.totalDist);
  document.getElementById('statUpdates').textContent = G.updates;

  // Speed (m/s → km/h)
  const elapsedSec = elapsed / 1000;
  const speed = elapsedSec > 5 ? ((G.totalDist / elapsedSec) * 3.6).toFixed(1) + ' km/h' : '—';
  document.getElementById('statSpeed').textContent = speed;

  // Google Maps link
  document.getElementById('gmapsBtn').href = `https://maps.google.com/?q=${lat},${lng}`;

  // Update history log (last 5)
  const recent = G.path.slice(-5).reverse();
  const histEl = document.getElementById('historyLog');
  histEl.innerHTML = recent.map(p => `
    <div class="log-item">
      <div class="log-dot"></div>
      <div>
        <div class="log-coords">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div>
        <div class="log-time">${new Date(p.time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}</div>
      </div>
    </div>
  `).join('');

  // Deviation check (if user moved >500m from start)
  if (G.totalDist > 500 && G.path.length > 2) {
    const startPt = G.path[0];
    const distFromStart = L.latLng(startPt.lat, startPt.lng).distanceTo(L.latLng(lat, lng));
    if (distFromStart > 800) {
      document.getElementById('devBadge').classList.add('show');
    }
  }
}

function setConnected(on) {
  const pill = document.getElementById('connPill');
  const lbl = document.getElementById('connLabel');
  if (on) {
    pill.classList.remove('offline');
    lbl.textContent = 'Live — updating';
  } else {
    pill.classList.add('offline');
    lbl.textContent = 'Signal lost';
    toast('⚠️ No updates received. User may be offline.', 'danger');
  }
}

function centerMap() {
  if (G.lastCoords && G.map) {
    G.map.flyTo([G.lastCoords.lat, G.lastCoords.lng], 17, { duration: 1 });
    toast('📍 Centered on user location', 'info');
  }
}
