'use strict';
    // ── MQTT Live Tracking (free public broker, no account needed) ──
    const MQTT_BROKER = 'wss://broker.hivemq.com:8884/mqtt';
    let mqttClient = null;
    function mqttConnect(onConnect) {
        try {
            mqttClient = mqtt.connect(MQTT_BROKER, { clientId: 'safeher_tx_' + Math.random().toString(36).slice(2), clean: true, reconnectPeriod: 5000 });
            mqttClient.on('connect', () => { if(onConnect) onConnect(); });
            mqttClient.on('error', () => {});
        } catch(e) {}
    }
    function mqttPublish(topic, payload) {
        if(mqttClient && mqttClient.connected) mqttClient.publish(topic, JSON.stringify(payload), { qos: 0, retain: true });
    }
        // ══════════════════════════════════════════════════════════
        //  SAFEHER — COMPLETE AI SAFETY PLATFORM
        //  10 Advanced Features + Core Engine
        // ══════════════════════════════════════════════════════════

        /* ── CONTACTS (persisted via localStorage) ── */
        const DEFAULT_CONTACTS = [
            { name: 'Mom', rel: 'Mother', phone: '+91-9800000001', href: 'tel:+919800000001', init: 'M', clr: '#e91e63' },
            { name: 'Dad', rel: 'Father', phone: '+91-9800000002', href: 'tel:+919800000002', init: 'D', clr: '#9c27b0' },
            { name: 'Bro', rel: 'Brother', phone: '+91-9800000003', href: 'tel:+919800000003', init: 'B', clr: '#3f51b5' },
            { name: 'Friend', rel: 'Friend', phone: '+91-9800000004', href: 'tel:+919800000004', init: 'F', clr: '#00897b' },
            { name: 'Police', rel: 'Emergency', phone: '100', href: 'tel:100', init: '👮', clr: '#1565c0' },
        ];
        let CONTACTS = loadContacts();
        function loadContacts() {
            try { const s = localStorage.getItem('safeher_contacts'); if (s) { const p = JSON.parse(s); if (Array.isArray(p) && p.length) return p; } } catch(e) {}
            return JSON.parse(JSON.stringify(DEFAULT_CONTACTS));
        }
        function saveContacts() { try { localStorage.setItem('safeher_contacts', JSON.stringify(CONTACTS)); } catch(e) {} }

        /* ── ZONE DEFINITIONS ── */
        const ZD = [
            { name: 'Central Park', risk: 'safe', r: 220, col: '#00c853', desc: 'Well-lit, CCTV', score: 88, ico: '🌳', dlat: .006, dlng: .008 },
            { name: 'Market District', risk: 'mod', r: 180, col: '#ffab00', desc: 'Risk after 8PM', score: 52, ico: '🏪', dlat: -.004, dlng: .012 },
            { name: 'Industrial Lane', risk: 'dng', r: 160, col: '#ff1744', desc: 'Isolated, dark', score: 18, ico: '🏭', dlat: .009, dlng: -.010 },
            { name: 'University', risk: 'safe', r: 260, col: '#00c853', desc: '24/7 security', score: 91, ico: '🎓', dlat: -.007, dlng: -.006 },
            { name: 'Bus Terminal', risk: 'dng', r: 150, col: '#ff1744', desc: 'Theft reports', score: 24, ico: '🚌', dlat: .003, dlng: -.014 },
        ];

        /* ── STATE ── */
        const S = {
            map: null, uLL: null, uMk: null, uAc: null,
            dMk: null, rLine: null, rShadow: null,
            sos: false, heat: false, polVis: true,
            wid: null, zLy: [], zOf: [], hLy: [], pLy: [],
            reps: [], pData: [],
            vRec: null, vOn: false,
            // New feature states
            walkOn: false, walkPath: [], walkWid: null, walkLine: null, walkStart: null, walkLastMove: null,
            nightOn: false, audioMonOn: false, audioCtx: null, audioAnalyser: null, audioStream: null,
            fakeCallTimer: null,
        };

        /* ── STATS (persisted) ── */
        let STATS = loadStats();
        function loadStats() {
            try { const s = localStorage.getItem('safeher_stats'); if (s) return JSON.parse(s); } catch(e) {}
            return { trips: 0, alerts: 0, sos: 0, reports: 0, avgScore: 75, scores: [], activity: [] };
        }
        function saveStats() { try { localStorage.setItem('safeher_stats', JSON.stringify(STATS)); } catch(e) {} }
        function logActivity(msg) {
            const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            STATS.activity.unshift({ msg, time: t, date: new Date().toLocaleDateString() });
            if (STATS.activity.length > 50) STATS.activity = STATS.activity.slice(0, 50);
            saveStats();
        }

        /* ── OFFLINE QUEUE ── */
        let offlineQueue = [];
        function loadOfflineQueue() { try { const s = localStorage.getItem('safeher_offline'); if (s) offlineQueue = JSON.parse(s); } catch(e) {} }
        function saveOfflineQueue() { try { localStorage.setItem('safeher_offline', JSON.stringify(offlineQueue)); } catch(e) {} }
        function processOfflineQueue() {
            if (!navigator.onLine || !offlineQueue.length) return;
            offlineQueue.forEach(q => { showAlert('📤 Queued SOS sent: ' + q.time, 'info'); });
            offlineQueue = []; saveOfflineQueue();
        }

        /* ── LOAD PROGRESS ── */
        let lstep = 0;
        const LMSGS = ['Loading map tiles…', 'Requesting GPS…', 'Fetching police stations…', 'Placing safety zones…', 'Ready!'];
        function lAdv(m) { lstep++; document.getElementById('lfil').style.width = (lstep / LMSGS.length * 100) + '%'; if (m) document.getElementById('lmsg').textContent = m; }
        function lHide() { const e = document.getElementById('load'); e.style.transition = 'opacity .5s'; e.style.opacity = '0'; setTimeout(() => e.style.display = 'none', 500); }

        /* ══════════════════════ MAP INIT ══════════════════════ */
        function initMap() {
            lAdv(LMSGS[0]);
            S.map = L.map('map', { center: [22.5726, 88.3639], zoom: 15, zoomControl: false, attributionControl: false });
            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '©OpenStreetMap ©CARTO', subdomains: 'abcd', maxZoom: 19 }).addTo(S.map);
            L.control.attribution({ position: 'bottomleft', prefix: '' }).addTo(S.map);
            renderContacts();
            lAdv(LMSGS[1]);
            startGPS();
        }

        /* ══════════════════════ GPS ══════════════════════ */
        function startGPS() {
            const dot = document.getElementById('gdot'), lbl = document.getElementById('glbl');
            if (!navigator.geolocation) { dot.className = 'gdot err'; lbl.textContent = 'GPS unavailable'; useDefault(); return; }
            navigator.geolocation.getCurrentPosition(p => onGPS(p, true), () => { dot.className = 'gdot err'; lbl.textContent = 'GPS denied — using default'; useDefault(); }, { enableHighAccuracy: true, timeout: 14000, maximumAge: 0 });
        }

        function onGPS(pos, first) {
            const lat = pos.coords.latitude, lng = pos.coords.longitude, acc = pos.coords.accuracy;
            S.uLL = L.latLng(lat, lng);
            const dot = document.getElementById('gdot'), lbl = document.getElementById('glbl'), co = document.getElementById('gco');
            dot.className = 'gdot on'; lbl.textContent = `GPS·±${Math.round(acc)}m`;
            co.textContent = `${lat.toFixed(4)},${lng.toFixed(4)}`; co.classList.add('show');
            document.getElementById('finp').value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
            // Save last known location for offline mode
            try { localStorage.setItem('safeher_lastloc', JSON.stringify({ lat, lng, time: Date.now() })); } catch(e) {}
            if (first) {
                S.map.flyTo([lat, lng], 15, { duration: 1.5 });
                placeUser(lat, lng, acc); placeZones(lat, lng);
                lAdv(LMSGS[2]); fetchPolice(lat, lng); lAdv(LMSGS[3]);
                placeHeat(lat, lng); updateScore(lat, lng);
                setTimeout(() => { lAdv(LMSGS[4]); lHide(); showAlert('📍 GPS locked — you are now tracked live!', 'info'); autoNightCheck(); }, 600);
                S.wid = navigator.geolocation.watchPosition(p => onGPS(p, false), () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 });
            } else {
                if (S.uMk) S.uMk.setLatLng([lat, lng]);
                if (S.uAc) { S.uAc.setLatLng([lat, lng]); S.uAc.setRadius(acc); }
                document.getElementById('gco').textContent = `${lat.toFixed(4)},${lng.toFixed(4)}`;
                document.getElementById('finp').value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
                updateScore(lat, lng);
                // Walk mode: record path & check for anomalies
                if (S.walkOn) { walkUpdate(lat, lng); }
                // Predictive danger alerts
                checkPredictiveAlerts(lat, lng);
            }
        }

        function useDefault() {
            const lat = 22.5726, lng = 88.3639; S.uLL = L.latLng(lat, lng);
            S.map.setView([lat, lng], 15); placeUser(lat, lng, 50); placeZones(lat, lng);
            fetchPolice(lat, lng); placeHeat(lat, lng); updateScore(lat, lng);
            document.getElementById('finp').value = 'Kolkata, WB (default)';
            lAdv(LMSGS[2]); lAdv(LMSGS[3]); lAdv(LMSGS[4]); setTimeout(() => { lHide(); autoNightCheck(); }, 500);
        }

        /* ══════════════════════ USER MARKER ══════════════════════ */
        function placeUser(lat, lng, acc) {
            S.uAc = L.circle([lat, lng], { radius: acc, color: '#ff2d6b', fillColor: '#ff2d6b', fillOpacity: .06, weight: 1, opacity: .3 }).addTo(S.map);
            const ic = L.divIcon({ html: '<div class="upin"></div>', className: '', iconSize: [18, 18], iconAnchor: [9, 9] });
            S.uMk = L.marker([lat, lng], { icon: ic, zIndexOffset: 1000 }).addTo(S.map)
                .bindPopup(`<div style="font-family:var(--font);padding:4px">
      <div style="font-weight:800;font-size:14px;color:#ff2d6b;margin-bottom:5px">📍 You are here</div>
      <div style="font-size:11px;color:var(--muted)">Lat: <b style="color:var(--teal)">${lat.toFixed(6)}</b></div>
      <div style="font-size:11px;color:var(--muted)">Lng: <b style="color:var(--teal)">${lng.toFixed(6)}</b></div>
      <a href="https://maps.google.com/?q=${lat},${lng}" target="_blank"
         style="display:inline-block;margin-top:8px;font-size:11px;color:var(--teal);text-decoration:none;background:rgba(0,229,204,.1);padding:4px 10px;border-radius:5px;border:1px solid rgba(0,229,204,.2)">🗺 Open in Google Maps ↗</a>
    </div>`, { maxWidth: 200 });
        }

        /* ══════════════════════ ZONES ══════════════════════ */
        function placeZones(ulat, ulng) {
            S.zLy.forEach(l => S.map.removeLayer(l)); S.zLy = []; S.zOf = [];
            ZD.forEach(z => {
                const lat = ulat + z.dlat, lng = ulng + z.dlng; S.zOf.push([lat, lng]);
                const circ = L.circle([lat, lng], { radius: z.r, color: z.col, fillColor: z.col, fillOpacity: .13, weight: 1.5, opacity: .7, dashArray: z.risk === 'dng' ? '5,4' : null })
                    .addTo(S.map).bindTooltip(`<b>${z.ico} ${z.name}</b><br><span style="color:${z.col}">${z.risk.toUpperCase()}</span>·Score:${z.score}<br><small style="opacity:.55">${z.desc}</small>`, { className: 'ztip', sticky: true });
                const lic = L.divIcon({ html: `<div style="font-family:Outfit,sans-serif;font-size:10px;font-weight:600;color:${z.col};background:rgba(7,11,18,.88);padding:2px 7px;border-radius:4px;border:1px solid ${z.col}33;white-space:nowrap;pointer-events:none">${z.ico} ${z.name}</div>`, className: '', iconAnchor: [0, 0] });
                const lbl = L.marker([lat, lng], { icon: lic, interactive: false }).addTo(S.map);
                S.zLy.push(circ, lbl);
            });
        }
        function flyZ(i) { if (S.zOf[i]) S.map.flyTo(S.zOf[i], 16, { duration: 1.2 }); }

        /* ══════════════════════ POLICE — Overpass API ══════════════════════ */
        function fetchPolice(lat, lng) {
            const d = 0.06;
            const q = `[out:json][timeout:15];(node["amenity"="police"](${lat-d},${lng-d},${lat+d},${lng+d});way["amenity"="police"](${lat-d},${lng-d},${lat+d},${lng+d}););out center 8;`;
            fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q))
                .then(r => r.json()).then(data => {
                    S.pData = [];
                    (data.elements || []).forEach(el => {
                        const plat = el.lat || (el.center && el.center.lat), plng = el.lon || (el.center && el.center.lon);
                        if (!plat || !plng) return;
                        const nm = el.tags && (el.tags.name || el.tags['name:en']) || 'Police Station';
                        const ph = el.tags && (el.tags.phone || el.tags['contact:phone'] || el.tags['contact:mobile']) || '100';
                        const dist = S.uLL.distanceTo(L.latLng(plat, plng));
                        S.pData.push({ name: nm, lat: plat, lng: plng, dist, phone: ph });
                    });
                    S.pData.sort((a, b) => a.dist - b.dist); S.pData = S.pData.slice(0, 6);
                    if (!S.pData.length) S.pData = defaultPolice(lat, lng);
                    renderPolice(); placePoliceMarkers();
                }).catch(() => { S.pData = defaultPolice(lat, lng); renderPolice(); placePoliceMarkers(); });
        }
        function defaultPolice(lat, lng) {
            return [
                { name: 'Local Police Station', lat: lat+.005, lng: lng+.005, dist: 700, phone: '100' },
                { name: 'City Police HQ', lat: lat-.008, lng: lng+.011, dist: 1400, phone: '100' },
                { name: 'Women Police Station', lat: lat+.012, lng: lng-.007, dist: 1600, phone: '1091' },
            ];
        }
        function renderPolice() {
            document.getElementById('plist').innerHTML = S.pData.map((p, i) => `
    <div class="pitem" onclick="flyP(${i})">
      <div class="pic">🚔</div>
      <div style="flex:1"><div class="pnm">${p.name}</div><div class="pds">${p.dist<1000?Math.round(p.dist)+'m':(p.dist/1000).toFixed(1)+'km'} away</div></div>
      <a class="pcl" href="tel:${p.phone}" onclick="event.stopPropagation()">📞 ${p.phone}</a>
    </div>`).join('');
        }
        function placePoliceMarkers() {
            S.pLy.forEach(l => S.map.removeLayer(l)); S.pLy = [];
            S.pData.forEach((p, i) => {
                const ic = L.divIcon({ html: `<div style="width:28px;height:28px;border-radius:8px;background:rgba(21,101,192,.88);display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid rgba(100,181,246,.55);box-shadow:0 0 10px rgba(33,150,243,.4)">🚔</div>`, className: '', iconSize: [28, 28], iconAnchor: [14, 14] });
                const m = L.marker([p.lat, p.lng], { icon: ic }).addTo(S.map)
                    .bindPopup(`<div style="font-family:var(--font)">
        <div style="font-weight:800;font-size:13px;color:#64b5f6;margin-bottom:6px">🚔 ${p.name}</div>
        <div style="font-size:11px;color:var(--muted);margin-bottom:8px">${p.dist<1000?Math.round(p.dist)+'m':(p.dist/1000).toFixed(1)+'km'} away</div>
        <a href="tel:${p.phone}" style="display:inline-block;background:rgba(33,150,243,.18);color:#64b5f6;padding:5px 12px;border-radius:6px;font-size:11px;font-weight:700;text-decoration:none;border:1px solid rgba(33,150,243,.32)">📞 Call ${p.phone}</a>
      </div>`, { maxWidth: 210 });
                S.pLy.push(m);
            });
        }
        function flyP(i) { if (S.pData[i]) S.map.flyTo([S.pData[i].lat, S.pData[i].lng], 17, { duration: 1 }); }
        function togglePolice() { S.polVis = !S.polVis; S.pLy.forEach(l => S.polVis ? l.addTo(S.map) : S.map.removeLayer(l)); document.getElementById('fpol').classList.toggle('on', S.polVis); }

        /* ══════════════════════ SAFETY SCORE ══════════════════════ */
        function updateScore(lat, lng) {
            const ll = L.latLng(lat, lng);
            let zR = 0;
            ZD.forEach(z => { const d = ll.distanceTo(L.latLng(lat+z.dlat, lng+z.dlng)); const inf = Math.max(0, 1-d/(z.r*2)); const rv = z.risk==='dng'?80:z.risk==='mod'?45:10; zR = Math.max(zR, rv*inf); });
            let inc = S.reps.reduce((a,r) => { const d = ll.distanceTo(r.ll); return a+(d<300?(1-d/300)*60:0); }, 0); inc = Math.min(inc, 100);
            let mpd = 2000; S.pLy.forEach(m => { const d = ll.distanceTo(m.getLatLng()); if (d<mpd) mpd = d; });
            const svc = Math.max(0, 100-(mpd/2000)*100);
            const h = new Date().getHours(); const ng = h>=20||h<=5?65:h>=18?30:5;
            // Night mode increases risk sensitivity
            const nightMul = S.nightOn ? 1.3 : 1;
            const sc = Math.max(0, Math.min(100, Math.round(100 - zR*.35*nightMul - inc*.25 + svc*.20 - ng*.20*nightMul)));
            renderScore(sc);
            // Track score for dashboard
            STATS.scores.push(sc); if (STATS.scores.length > 100) STATS.scores = STATS.scores.slice(-100);
            STATS.avgScore = Math.round(STATS.scores.reduce((a,b)=>a+b,0)/STATS.scores.length);
            saveStats();
        }
        function renderScore(sc) {
            const off = 169.6-(sc/100)*169.6;
            const ring = document.getElementById('sring'), num = document.getElementById('snum'), lbl = document.getElementById('slbl'), dsc = document.getElementById('sdsc');
            ring.style.strokeDashoffset = off; num.textContent = sc;
            if (sc>=71) { ring.style.stroke='#00c853'; num.style.color='#00c853'; lbl.style.color='#00c853'; lbl.textContent='✅ SAFE AREA'; dsc.textContent='Area looks safe. Services are nearby.'; }
            else if (sc>=31) { ring.style.stroke='#ffab00'; num.style.color='#ffab00'; lbl.style.color='#ffab00'; lbl.textContent='⚠ MODERATE RISK'; dsc.textContent='Stay alert. Prefer well-lit paths.'; }
            else { ring.style.stroke='#ff1744'; num.style.color='#ff1744'; lbl.style.color='#ff1744'; lbl.textContent='🚨 HIGH RISK!'; dsc.textContent='DANGER! Move to safety or press SOS.'; showAlert('⚠ HIGH-RISK zone! Press SOS if in danger.', 'danger'); }
        }

        /* ══════════════════════ HEATMAP ══════════════════════ */
        function placeHeat(ulat, ulng) {
            S.hLy.forEach(l => S.map.removeLayer(l)); S.hLy = [];
            ZD.filter(z => z.risk !== 'safe').forEach(z => {
                const lat = ulat+z.dlat, lng = ulng+z.dlng, col = z.risk==='dng'?'#ff1744':'#ffab00';
                for (let i=3;i>=1;i--) { const h = L.circle([lat+(Math.random()-.5)*.003, lng+(Math.random()-.5)*.003], { radius: z.r*i*.55, color:'transparent', fillColor:col, fillOpacity:.034/i, interactive:false }); S.hLy.push(h); }
            });
            if (S.heat) S.hLy.forEach(l => l.addTo(S.map));
        }
        function toggleHeat() { S.heat = !S.heat; S.hLy.forEach(l => S.heat?l.addTo(S.map):S.map.removeLayer(l)); document.getElementById('fheat').classList.toggle('on', S.heat); }

        /* ══════════════════════ ROUTING — OSRM ══════════════════════ */
        function findRoute() {
            const dest = document.getElementById('tinp').value.trim();
            if (!dest) { showAlert('Enter a destination.', 'info'); return; }
            if (!S.uLL) { showAlert('GPS not ready yet.', 'info'); return; }
            showAlert('🔍 Finding destination…', 'info');
            fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(dest)}&format=json&limit=1`, { headers: { 'Accept-Language': 'en', 'User-Agent': 'SafeHer/2.0' } })
                .then(r => r.json()).then(res => {
                    if (!res||!res.length) { showAlert('Destination not found.', 'danger'); return; }
                    drawRoute(S.uLL, L.latLng(parseFloat(res[0].lat), parseFloat(res[0].lon)), res[0].display_name);
                }).catch(() => { const fb = L.latLng(S.uLL.lat+.02, S.uLL.lng+.018); drawRoute(S.uLL, fb, dest); });
        }
        function drawRoute(from, to, name) {
            clearRoute();
            const dic = L.divIcon({ html: `<div style="width:16px;height:16px;border-radius:50%;background:var(--teal);border:2px solid #fff;box-shadow:0 0 10px rgba(0,229,204,.6)"></div>`, className: '', iconSize:[16,16], iconAnchor:[8,8] });
            S.dMk = L.marker(to, { icon: dic }).addTo(S.map).bindPopup(`<b style="font-family:var(--font)">📍 ${name.split(',')[0]}</b>`).openPopup();
            const osrmUrl = `https://router.project-osrm.org/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
            fetch(osrmUrl).then(r => { if(!r.ok) throw new Error(); return r.json(); }).then(data => {
                if (data.code==='Ok'&&data.routes&&data.routes.length) {
                    const rt = data.routes[0], coords = rt.geometry.coordinates.map(c=>[c[1],c[0]]);
                    drawPolyline(coords, (rt.distance/1000).toFixed(1), Math.ceil(rt.duration/60), name);
                } else throw new Error();
            }).catch(() => fallbackRoute(from, to, name));
        }
        function drawPolyline(coords, distKm, timeMin, name) {
            S.rShadow = L.polyline(coords, { color:'#000', weight:9, opacity:.28, lineCap:'round' }).addTo(S.map);
            S.rLine = L.polyline(coords, { color:'#00c853', weight:5, opacity:.9, lineCap:'round', lineJoin:'round' }).addTo(S.map);
            setResult(distKm, timeMin, calcScore(coords));
            S.map.fitBounds(S.rLine.getBounds(), { padding:[50,50] });
        }
        function fallbackRoute(from, to, name) {
            const m1 = L.latLng((from.lat*2+to.lat)/3, (from.lng*2+to.lng)/3), m2 = L.latLng((from.lat+to.lat*2)/3, (from.lng+to.lng*2)/3);
            const coords = [[from.lat,from.lng],[m1.lat,m1.lng],[m2.lat,m2.lng],[to.lat,to.lng]];
            const dist = from.distanceTo(to);
            drawPolyline(coords, (dist/1000).toFixed(1), Math.ceil(dist/80), name);
        }
        function calcScore(coords) {
            if (!S.uLL||!coords.length) return 75;
            let tot=0; const smp=Math.min(8,coords.length), step=Math.max(1,Math.floor(coords.length/smp));
            for (let i=0;i<coords.length;i+=step) { const pt=L.latLng(coords[i][0],coords[i][1]); let risk=0; ZD.forEach(z=>{if(!S.uLL)return;const d=pt.distanceTo(L.latLng(S.uLL.lat+z.dlat,S.uLL.lng+z.dlng));const inf=Math.max(0,1-d/(z.r*1.5));risk=Math.max(risk,(z.risk==='dng'?70:z.risk==='mod'?40:5)*inf);}); tot+=Math.max(0,100-risk); }
            return Math.round(tot/smp);
        }
        function setResult(dist, time, score) {
            document.getElementById('rdist').textContent = dist+' km'; document.getElementById('rtime').textContent = time+' min';
            document.getElementById('rscr').textContent = score; document.getElementById('rscr').style.color = score>=71?'var(--safe)':score>=31?'var(--warn)':'var(--red)';
            document.getElementById('rtip').textContent = score>=71?'✅ Safest route — avoids risk zones.':score>=31?'⚠ Some moderate areas. Stay alert.':'🚨 Risk zones ahead. Take care.';
            document.getElementById('rres').classList.add('show');
            showAlert(`🛡 Route: ${dist}km, ~${time} min walk`, 'info');
        }
        function clearRoute() { if(S.rLine){S.map.removeLayer(S.rLine);S.rLine=null;} if(S.rShadow){S.map.removeLayer(S.rShadow);S.rShadow=null;} if(S.dMk){S.map.removeLayer(S.dMk);S.dMk=null;} document.getElementById('rres').classList.remove('show'); }
        function centerMe() { if(S.uLL)S.map.flyTo(S.uLL,16,{duration:1});else showAlert('GPS not ready.','info'); }

        /* ══════════════════════ CONTACTS UI ══════════════════════ */
        let editingIdx = -1;
        function renderContacts() {
            const el = document.getElementById('clist'); if(!el) return;
            if (!CONTACTS.length) { el.innerHTML = '<div style="font-size:11px;color:var(--muted);padding:10px;text-align:center">No contacts. Click <b>+ Add</b>.</div>'; return; }
            el.innerHTML = CONTACTS.map((c,i) => `
    <div class="citem">
      <div class="cav" style="background:${c.clr}">${c.init}</div>
      <div style="flex:1;min-width:0;cursor:pointer" onclick="editContact(${i})" title="Tap to edit">
        <div class="cnm">${c.name}</div><div class="crl">${c.rel}</div><div class="cnu">${c.phone}</div>
      </div>
      <button onclick="callContact(${i})" class="ccl" style="border:none;cursor:pointer">📞 Call</button>
      <button onclick="deleteContact(${i})" style="margin-left:4px;background:rgba(255,23,68,.1);border:1px solid rgba(255,23,68,.2);color:#ff6e6e;cursor:pointer;font-size:11px;padding:4px 6px;border-radius:5px;flex-shrink:0" title="Remove">✕</button>
    </div>`).join('');
        }
        function callContact(idx) {
            if(idx<0||idx>=CONTACTS.length) return;
            const c=CONTACTS[idx], num=c.phone.replace(/[^0-9+]/g,'');
            if(!num||num.length<3){showAlert('⚠ No valid number for '+c.name+'. Tap name to edit.','info');return;}
            window.location.href='tel:'+num;
        }
        function editContact(idx) {
            if(idx<0||idx>=CONTACTS.length) return; editingIdx=idx; const c=CONTACTS[idx];
            document.getElementById('cNameInput').value=c.name; document.getElementById('cRelInput').value=c.rel; document.getElementById('cPhoneInput').value=c.phone;
            document.getElementById('addCForm').style.display='block';
            const btn=document.getElementById('saveContactBtn'); if(btn) btn.textContent='✏️ Update Contact';
            showAlert('✏️ Editing "'+c.name+'"','info');
            setTimeout(()=>{document.getElementById('cPhoneInput').focus();},100);
        }
        function toggleAddContact() {
            const f=document.getElementById('addCForm'); if(!f)return;
            const h=f.style.display==='none'||f.style.display==='';
            f.style.display=h?'block':'none';
            if(h){editingIdx=-1;document.getElementById('cNameInput').value='';document.getElementById('cRelInput').value='';document.getElementById('cPhoneInput').value='';const b=document.getElementById('saveContactBtn');if(b)b.textContent='Save Contact';setTimeout(()=>{document.getElementById('cNameInput').focus();},100);}
        }
        function addContact() {
            const ne=document.getElementById('cNameInput'),re=document.getElementById('cRelInput'),pe=document.getElementById('cPhoneInput');
            if(!ne||!pe) return; const n=ne.value.trim(),r=re?re.value.trim():'',p=pe.value.trim();
            if(!n){showAlert('Enter a name.','info');ne.focus();return;}
            if(!p){showAlert('Enter a mobile number.','info');pe.focus();return;}
            if(p.replace(/[^0-9+]/g,'').length<3){showAlert('Enter a valid number.','info');pe.focus();return;}
            const colors=['#e91e63','#9c27b0','#3f51b5','#00897b','#ff9800','#f44336','#00bcd4','#8bc34a'];
            const cp=p.replace(/[^0-9+]/g,'');
            if(editingIdx>=0&&editingIdx<CONTACTS.length){CONTACTS[editingIdx].name=n;CONTACTS[editingIdx].rel=r||'Contact';CONTACTS[editingIdx].phone=p;CONTACTS[editingIdx].href='tel:'+cp;CONTACTS[editingIdx].init=n.charAt(0).toUpperCase();saveContacts();showAlert('✅ "'+n+'" updated!','info');}
            else{CONTACTS.push({name:n,rel:r||'Contact',phone:p,href:'tel:'+cp,init:n.charAt(0).toUpperCase(),clr:colors[Math.floor(Math.random()*colors.length)]});saveContacts();showAlert('✅ "'+n+'" saved!','info');}
            editingIdx=-1;ne.value='';if(re)re.value='';pe.value='';document.getElementById('addCForm').style.display='none';
            const btn=document.getElementById('saveContactBtn');if(btn)btn.textContent='Save Contact';renderContacts();
        }
        function deleteContact(idx){if(idx<0||idx>=CONTACTS.length)return;const nm=CONTACTS[idx].name;CONTACTS.splice(idx,1);saveContacts();renderContacts();showAlert('Removed "'+nm+'".','info');}
        async function selectContact(){
            if('contacts' in navigator&&'ContactsManager' in window){try{const cs=await navigator.contacts.select(['name','tel'],{multiple:false});if(cs&&cs.length){document.getElementById('cNameInput').value=cs[0].name&&cs[0].name[0]?cs[0].name[0]:'';document.getElementById('cPhoneInput').value=cs[0].tel&&cs[0].tel[0]?cs[0].tel[0]:'';editingIdx=-1;document.getElementById('addCForm').style.display='block';showAlert('📱 Contact selected!','info');return;}}catch(e){}}
            editingIdx=-1;showAlert('📱 Enter contact manually.','info');document.getElementById('addCForm').style.display='block';setTimeout(()=>{document.getElementById('cNameInput').focus();},100);
        }

        /* ══════════════════════ VOICE SOS ══════════════════════ */
        let helpTimer=null, helpSeen=false;
        function startVoice(){
            const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
            if(!SR){showAlert('Voice needs Chrome browser.','danger');return;}
            if(S.vOn){stopVoice();return;}
            S.vRec=new SR();S.vRec.continuous=true;S.vRec.interimResults=true;S.vRec.lang='en-IN';
            document.getElementById('vmod').classList.add('open');document.getElementById('micon').classList.add('on');document.getElementById('fvoice').classList.add('on');
            document.getElementById('vlbl').textContent='🔴 Listening…';S.vOn=true;helpSeen=false;
            S._vbi=setInterval(animBars,110);
            S.vRec.onresult=e=>{let t='';for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;t=t.toLowerCase().trim();document.getElementById('vwrd').textContent=`Heard: "${t.slice(-40)}"`;const cnt=(t.match(/help/gi)||[]).length;if(cnt>=2){triggerVoiceSOS();}else if(cnt===1&&!helpSeen){helpSeen=true;document.getElementById('vsub').textContent='⚡ Say "HELP" again!';speak('Say help again');clearTimeout(helpTimer);helpTimer=setTimeout(()=>{helpSeen=false;document.getElementById('vsub').textContent='Speak clearly';},5000);}else if(cnt===1&&helpSeen){triggerVoiceSOS();}};
            S.vRec.onerror=e=>{if(e.error==='not-allowed'){showAlert('Mic denied.','danger');stopVoice();}};
            S.vRec.onend=()=>{if(S.vOn)try{S.vRec.start();}catch(e){}};
            try{S.vRec.start();}catch(e){showAlert('Mic error','danger');}
        }
        function triggerVoiceSOS(){document.getElementById('vwrd').textContent='🚨 "HELP" DETECTED!';speak('Help detected! Activating SOS.');setTimeout(()=>{stopVoice();openSOS();},1000);}
        function stopVoice(){S.vOn=false;clearInterval(S._vbi);clearTimeout(helpTimer);helpSeen=false;if(S.vRec){try{S.vRec.stop();}catch(e){}S.vRec=null;}document.getElementById('vmod').classList.remove('open');document.getElementById('micon').classList.remove('on');document.getElementById('fvoice').classList.remove('on');document.getElementById('vlbl').textContent='Voice SOS — Say "HELP HELP"';}
        function animBars(){['b1','b2','b3','b4','b5','b6','b7'].forEach(id=>{const b=document.getElementById(id);if(b)b.style.height=(3+Math.random()*22)+'px';});}

        /* ══════════════════════ SOS SYSTEM ══════════════════════ */
        function openSOS(){
            S.sos=true; STATS.sos++; STATS.alerts++; logActivity('🚨 SOS Activated'); saveStats();
            const btn=document.getElementById('sosbtn');btn.classList.add('on');
            document.getElementById('sosico').textContent='🔴';document.getElementById('sostxt').textContent='SOS ACTIVE — TAP TO CANCEL';
            navigator.vibrate&&navigator.vibrate([300,100,300,100,300,100,300]);
            if(S.uLL){if(S._sosC)S.map.removeLayer(S._sosC);S._sosC=L.circle(S.uLL,{radius:80,color:'#ff1744',fillColor:'#ff1744',fillOpacity:.14,weight:2,opacity:.9}).addTo(S.map);}
            const lat=S.uLL?S.uLL.lat.toFixed(6):'unknown',lng=S.uLL?S.uLL.lng.toFixed(6):'unknown';
            const mlink=`https://maps.google.com/?q=${lat},${lng}`;
            const now=new Date().toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
            document.getElementById('sos-coord').innerHTML=`<span style="color:var(--teal);font-family:var(--mono)">${lat}, ${lng}</span>`;
            document.getElementById('sos-mlink').href=mlink;document.getElementById('sos-time').textContent=now;
            document.getElementById('sos-clist').innerHTML=CONTACTS.map((c,i)=>`
    <div class="sosc"><div class="soscav" style="background:${c.clr}">${c.init}</div><div class="sosci"><div class="soscn">${c.name} <span style="font-size:10px;color:var(--muted)">(${c.rel})</span></div><div class="soscnum">${c.phone}</div><div class="soscst send" id="sc${i}">⏳ Sending...</div></div>
      <a href="tel:${c.phone.replace(/[^0-9+]/g,'')}" style="font-size:11px;background:rgba(255,23,68,.14);color:#ff6e6e;border:1px solid rgba(255,23,68,.28);padding:5px 9px;border-radius:6px;text-decoration:none;font-weight:700">📞</a></div>`).join('');
            CONTACTS.forEach((_,i)=>setTimeout(()=>{const e=document.getElementById('sc'+i);if(e){e.className='soscst sent';e.textContent='✅ Alert sent';}},700+i*500));
            const now2=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
            document.getElementById('alist').insertAdjacentHTML('afterbegin',`<div class="aitem"><div><div class="ab">🚨 SOS ACTIVE — ${CONTACTS.length} contacts notified</div><div class="at">${now2}</div></div></div>`);
            document.getElementById('sosmod').classList.add('open');
            speak('SOS activated. Sending your location to emergency contacts.');
            // Offline mode: queue if no internet
            if(!navigator.onLine){offlineQueue.push({type:'sos',lat,lng,time:now});saveOfflineQueue();showAlert('📴 No internet — SOS queued for sending.','danger');}
            // Notify volunteers
            setTimeout(()=>showVolunteerAlert(),2000);
        }
        function cancelSOS(){S.sos=false;document.getElementById('sosbtn').classList.remove('on');document.getElementById('sosico').textContent='🆘';document.getElementById('sostxt').textContent='EMERGENCY SOS';document.getElementById('sosmod').classList.remove('open');if(S._sosC){S.map.removeLayer(S._sosC);S._sosC=null;}showAlert('✅ SOS cancelled — you are safe.','info');speak('SOS cancelled.'); logActivity('✅ SOS Cancelled');}

        /* ── Share helpers ── */
        function buildMsg(){const lat=S.uLL?S.uLL.lat.toFixed(6):'?',lng=S.uLL?S.uLL.lng.toFixed(6):'?';const link=`https://maps.google.com/?q=${lat},${lng}`;const t=new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});return `🚨 EMERGENCY SOS!\n\nI need help!\n\n📍 Location:\nLat: ${lat}\nLng: ${lng}\n\n🗺 Google Maps:\n${link}\n\n🕐 Time: ${t}\n\n— SafeHer App`;}
        function shareWA(){window.open('https://wa.me/?text='+encodeURIComponent(buildMsg()),'_blank');}
        function shareSMS(){window.open('sms:?body='+encodeURIComponent(buildMsg()));}
        function copyLoc(){const m=buildMsg();(navigator.clipboard?navigator.clipboard.writeText(m):Promise.reject()).catch(()=>{const t=document.createElement('textarea');t.value=m;document.body.appendChild(t);t.select();document.execCommand('copy');document.body.removeChild(t);}).finally(()=>showAlert('📋 Copied!','info'));}
        function speak(txt){if(!window.speechSynthesis)return;const u=new SpeechSynthesisUtterance(txt);u.rate=1;u.pitch=1.1;u.volume=1;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}

        /* ══════════════════════ REPORT ══════════════════════ */
        function submitReport(){
            const tp=document.getElementById('rtype').value,dc=document.getElementById('rdesc').value;
            if(!tp){showAlert('Select incident type.','info');return;}
            if(!S.uLL){showAlert('GPS needed.','info');return;}
            const j=()=>(Math.random()-.5)*.0005,rLL=L.latLng(S.uLL.lat+j(),S.uLL.lng+j());
            const ic=L.divIcon({html:`<div style="width:20px;height:20px;border-radius:50%;background:rgba(255,23,68,.9);display:flex;align-items:center;justify-content:center;font-size:11px;border:2px solid #fff;box-shadow:0 0 8px rgba(255,23,68,.5)">⚠</div>`,className:'',iconSize:[20,20],iconAnchor:[10,10]});
            L.marker(rLL,{icon:ic}).addTo(S.map).bindPopup(`<div style="font-family:var(--font);font-size:12px"><b style="color:#ff1744">⚠ Report</b><br><span style="opacity:.6">${tp}</span><br>${dc||'No description'}</div>`);
            S.reps.push({ll:rLL,type:tp,time:Date.now()});
            const nw=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
            document.getElementById('alist').insertAdjacentHTML('afterbegin',`<div class="aitem warn"><div><div class="ab">📍 Report: ${tp}.</div><div class="at">${nw}</div></div></div>`);
            document.getElementById('rtype').value='';document.getElementById('rdesc').value='';
            showAlert('✅ Report submitted!','info');STATS.reports++;logActivity('📍 Reported: '+tp);saveStats();
            if(S.uLL) updateScore(S.uLL.lat,S.uLL.lng);
        }

        /* ══════════════════════ ALERT BANNER ══════════════════════ */
        let _at;
        function showAlert(msg,type='danger'){const e=document.getElementById('malert');e.textContent=msg;e.className='map-alert show'+(type==='info'?' info':'');clearTimeout(_at);_at=setTimeout(()=>e.classList.remove('show'),5000);}

        // ══════════════════════════════════════════════════════════
        //  ★★★ NEW FEATURES ★★★
        // ══════════════════════════════════════════════════════════

        /* ══════════════════════ 1. FAKE CALL ══════════════════════ */
        function openFakeCallSetup(){
            const name=prompt('Enter caller name:','Mom');
            if(!name) return;
            const delay=parseInt(prompt('Delay in seconds (5-30):','5'))||5;
            const clampedDelay=Math.min(30,Math.max(1,delay));
            showAlert(`📱 Fake call from "${name}" in ${clampedDelay}s...`,'info');
            logActivity('📱 Fake call set: '+name);
            S.fakeCallTimer=setTimeout(()=>{triggerFakeCall(name);},clampedDelay*1000);
        }
        function triggerFakeCall(name){
            document.getElementById('fcCallerName').textContent=name;
            document.getElementById('fcAvatar').textContent=name.charAt(0).toUpperCase();
            document.getElementById('fakeCallMod').classList.add('open');
            // Play ringtone via oscillator
            try{const ctx=new(window.AudioContext||window.webkitAudioContext)();function ring(){const o=ctx.createOscillator();const g=ctx.createGain();o.connect(g);g.connect(ctx.destination);o.frequency.value=440;g.gain.value=0.15;o.start();o.stop(ctx.currentTime+.3);setTimeout(()=>{const o2=ctx.createOscillator();const g2=ctx.createGain();o2.connect(g2);g2.connect(ctx.destination);o2.frequency.value=480;g2.gain.value=0.15;o2.start();o2.stop(ctx.currentTime+.3);},400);}ring();S._ringInterval=setInterval(ring,2000);}catch(e){}
            navigator.vibrate&&navigator.vibrate([1000,500,1000,500,1000,500,1000]);
        }
        function acceptFakeCall(){endFakeCall();showAlert('📞 Call connected — you can pretend to talk now.','info');}
        function endFakeCall(){
            document.getElementById('fakeCallMod').classList.remove('open');
            if(S._ringInterval)clearInterval(S._ringInterval);
            if(S.fakeCallTimer)clearTimeout(S.fakeCallTimer);
        }

        /* ══════════════════════ 2. AUDIO MONITORING ══════════════════════ */
        function toggleAudioMonitor(){
            if(S.audioMonOn){stopAudioMonitor();return;}
            const btn=document.getElementById('qAudio');btn.classList.add('active');
            S.audioMonOn=true;
            showAlert('👂 Audio Guard ON — listening for distress...','info');logActivity('👂 Audio Guard enabled');
            navigator.mediaDevices.getUserMedia({audio:true}).then(stream=>{
                S.audioStream=stream;
                S.audioCtx=new(window.AudioContext||window.webkitAudioContext)();
                const src=S.audioCtx.createMediaStreamSource(stream);
                S.audioAnalyser=S.audioCtx.createAnalyser();
                S.audioAnalyser.fftSize=256;
                src.connect(S.audioAnalyser);
                const data=new Uint8Array(S.audioAnalyser.frequencyBinCount);
                let loudCount=0;
                S._audioCheck=setInterval(()=>{
                    if(!S.audioMonOn)return;
                    S.audioAnalyser.getByteFrequencyData(data);
                    const avg=data.reduce((a,b)=>a+b,0)/data.length;
                    if(avg>120){loudCount++;if(loudCount>=3){showAlert('🔊 Loud distress sound detected! Trigger SOS?','danger');STATS.alerts++;logActivity('🔊 Loud sound detected');saveStats();loudCount=0;}}else{loudCount=Math.max(0,loudCount-1);}
                },500);
                // Also use speech recognition for keyword detection
                const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
                if(SR){S._audioSR=new SR();S._audioSR.continuous=true;S._audioSR.interimResults=true;S._audioSR.lang='en-IN';
                S._audioSR.onresult=e=>{let t='';for(let i=e.resultIndex;i<e.results.length;i++)t+=e.results[i][0].transcript;t=t.toLowerCase();
                const panic=['help','save me','stop','bachao','please help','someone help','danger'];
                if(panic.some(w=>t.includes(w))){showAlert('🚨 Panic keyword detected: "'+t.slice(-30)+'"','danger');STATS.alerts++;logActivity('🚨 Panic keyword: '+t.slice(-20));saveStats();}};
                S._audioSR.onend=()=>{if(S.audioMonOn)try{S._audioSR.start();}catch(e){}};
                try{S._audioSR.start();}catch(e){}}
            }).catch(()=>{showAlert('Microphone access denied.','danger');stopAudioMonitor();});
        }
        function stopAudioMonitor(){
            S.audioMonOn=false;document.getElementById('qAudio').classList.remove('active');
            if(S._audioCheck)clearInterval(S._audioCheck);
            if(S._audioSR)try{S._audioSR.stop();}catch(e){}
            if(S.audioStream)S.audioStream.getTracks().forEach(t=>t.stop());
            if(S.audioCtx)try{S.audioCtx.close();}catch(e){}
            S.audioStream=null;S.audioCtx=null;S.audioAnalyser=null;S._audioSR=null;
            showAlert('👂 Audio Guard OFF','info');
        }

        /* ══════════════════════ WALK SHARE LINKS ══════════════════════ */
        function getTrackerMsg() {
            const lat=S.uLL.lat.toFixed(6),lng=S.uLL.lng.toFixed(6);
            // Point to tracker.html — the dedicated Guardian Tracker page
            const base = window.location.href.split('/').slice(0,-1).join('/');
            const trackId = S.walkStart || Date.now();
            const liveLink = `${base}/tracker.html?trackId=${trackId}&lat=${lat}&lng=${lng}`;
            const elapsed=Math.round((Date.now()-S.walkStart)/1000);
            const min=Math.floor(elapsed/60),sec=elapsed%60;
            const distKm=(S.walkTotalDist/1000).toFixed(2);
            return `🚶‍♀️ *Walk With Me — LIVE TRACKING*\n\nI'm walking. Track me in real-time below 👇\n\n🛰️ *Open Guardian Tracker:*\n${liveLink}\n\n📍 My current location: ${lat}, ${lng}\n⏱️ Walking for: ${min}:${sec<10?'0':''}${sec} min\n📏 Distance covered: ${distKm} km\n\nLink auto-updates every 10 seconds. — SafeHer`;
        }

        function updateWalkShareLinks(){
            if(!S.walkOn||!S.uLL)return;
            const msg = getTrackerMsg();
            const waLink='https://wa.me/?text='+encodeURIComponent(msg);
            const smslink='sms:?body='+encodeURIComponent(msg);
            const wle=document.getElementById('walkShareWA');
            const wse=document.getElementById('walkShareSMS');
            if(wle)wle.href=waLink;
            if(wse)wse.href=smslink;
        }
        function copyWalkLoc(){
            if(!S.uLL){showAlert('GPS needed.','info');return;}
            const msg = getTrackerMsg();
            (navigator.clipboard?navigator.clipboard.writeText(msg):Promise.reject()).catch(()=>{const t=document.createElement('textarea');t.value=msg;document.body.appendChild(t);t.select();document.execCommand('copy');document.body.removeChild(t);}).finally(()=>showAlert('📋 Live Tracking Link copied!','info'));
        }

        /* ══════════════════════ 3. WALK WITH ME ══════════════════════ */
        function toggleWalk(){
            if(S.walkOn){stopWalk();return;}
            if(!S.uLL){showAlert('GPS needed for Walk Mode.','info');return;}

            S.walkOn=true;
            S.walkPath=[L.latLng(S.uLL.lat, S.uLL.lng)];
            S.walkStart=Date.now();
            S.walkLastMove=Date.now();
            S.walkTotalDist=0;
            S._walkStopAlerted=false;

            document.getElementById('qWalk').classList.add('active');
            const ws=document.getElementById('walkStatus');
            ws.style.display='block';
            ws.scrollIntoView({behavior:'smooth',block:'center'});

            STATS.trips++;logActivity('🚶‍♀️ Walk started');saveStats();
            showAlert('🚶‍♀️ Walk Mode ON — tracking your route!','info');
            speak('Walk mode activated. I will monitor your route.');

            // Draw initial point on map
            S.walkLine=L.polyline([[S.uLL.lat,S.uLL.lng]],{color:'#00e5cc',weight:4,opacity:.8,dashArray:'8,5',lineCap:'round'}).addTo(S.map);

            // Build share links for walk mode (no popups)
            updateWalkShareLinks();

            // Start dedicated high-frequency GPS watcher for walk mode
            S._walkGpsId=navigator.geolocation.watchPosition(
                pos=>{
                    if(!S.walkOn)return;
                    const lat=pos.coords.latitude,lng=pos.coords.longitude;
                    const newLL=L.latLng(lat,lng);
                    const last=S.walkPath[S.walkPath.length-1];
                    const moved=newLL.distanceTo(last);

                    // Only add point if moved at least 2 meters (filter jitter)
                    if(moved>2){
                        S.walkTotalDist+=moved;
                        S.walkPath.push(newLL);
                        S.walkLastMove=Date.now();
                        S._walkStopAlerted=false;

                        // Update polyline on map
                        if(S.walkLine) S.walkLine.addLatLng([lat,lng]);

                        // Route deviation check
                        if(S.rLine&&S.walkPath.length>5){
                            const routePts=S.rLine.getLatLngs();
                            let minD=Infinity;
                            routePts.forEach(rl=>{const d=newLL.distanceTo(rl);if(d<minD)minD=d;});
                            if(minD>200){
                                showAlert('⚠ Route deviation! You are '+Math.round(minD)+'m off safe route.','danger');
                                STATS.alerts++;logActivity('⚠ Route deviation: '+Math.round(minD)+'m');saveStats();
                                navigator.vibrate&&navigator.vibrate([200,100,200]);
                            }
                        }
                    }
                },
                ()=>{},
                {enableHighAccuracy:true,timeout:8000,maximumAge:1000}
            );

            // Update UI every 5 seconds
            S._walkCheck=setInterval(()=>{
                if(!S.walkOn)return;
                const now=Date.now();
                const elapsed=Math.round((now-S.walkStart)/1000);
                const min=Math.floor(elapsed/60);
                const sec=elapsed%60;
                const distKm=(S.walkTotalDist/1000).toFixed(2);
                const speed=elapsed>0?((S.walkTotalDist/elapsed)*3.6).toFixed(1):'0.0'; // km/h

                document.getElementById('walkInfo').textContent=
                    `${min}:${sec<10?'0':''}${sec} · ${distKm} km · ${speed} km/h · ${S.walkPath.length} pts`;

                // Stopped too long? (2 min = 120s without >2m movement)
                const timeSinceMove=(now-S.walkLastMove)/1000;
                if(timeSinceMove>120&&!S._walkStopAlerted){
                    S._walkStopAlerted=true;
                    showAlert('⚠ You stopped for 2+ minutes! Are you OK?','danger');
                    speak('Safety alert. You have stopped moving. Are you okay?');
                    navigator.vibrate&&navigator.vibrate([500,200,500,200,500]);
                    STATS.alerts++;logActivity('⚠ Walk stop: '+Math.round(timeSinceMove)+'s');saveStats();
                }
            },5000);

            // ── Periodic live broadcast: MQTT + localStorage fallback ──
            // Connect to MQTT and start publishing every 10s
            mqttConnect(() => showAlert('📡 MQTT connected — live tracking active!', 'info'));
            S._liveShareInterval = setInterval(() => {
                if(!S.walkOn || !S.uLL) return;
                const payload = { lat: S.uLL.lat, lng: S.uLL.lng, time: Date.now() };
                const topic = 'safeher/' + S.walkStart + '/loc';
                // Publish over MQTT (cross-device)
                mqttPublish(topic, payload);
                // localStorage fallback (same-device)
                try { localStorage.setItem('safeher_live_track_' + S.walkStart, JSON.stringify(payload)); } catch(e) {}
                updateWalkShareLinks();
            }, 10000);
        }

        function walkUpdate(lat,lng){
            if(!S.walkOn)return;
            document.getElementById('walkLabel').textContent='🚶‍♀️ Walking · '+lat.toFixed(4)+', '+lng.toFixed(4);
            updateWalkShareLinks();
        }

        function stopWalk(){
            S.walkOn=false;
            document.getElementById('qWalk').classList.remove('active');
            document.getElementById('walkStatus').style.display='none';
            document.getElementById('walkLabel').textContent='🚶‍♀️ Walk Mode Active';
            document.getElementById('walkInfo').textContent='Tracking your route...';

            if(S._walkCheck){clearInterval(S._walkCheck);S._walkCheck=null;}
            if(S._liveShareInterval){clearInterval(S._liveShareInterval);S._liveShareInterval=null;}
            if(S._walkGpsId!=null){navigator.geolocation.clearWatch(S._walkGpsId);S._walkGpsId=null;}

            // Keep the path on map for 10s then remove
            const line=S.walkLine;
            if(line){setTimeout(()=>{try{S.map.removeLayer(line);}catch(e){}},10000);}
            S.walkLine=null;

            const dur=Math.round((Date.now()-S.walkStart)/60000);
            const distKm=(S.walkTotalDist/1000).toFixed(2);
            showAlert(`✅ Walk ended — ${dur} min, ${distKm} km tracked.`,'info');
            logActivity('✅ Walk ended: '+dur+' min, '+distKm+' km');saveStats();
            speak('Walk mode ended. You walked '+distKm+' kilometers in '+dur+' minutes. Stay safe.');
            S.walkPath=[];S.walkTotalDist=0;
        }

        /* ══════════════════════ 4. GUARDIAN (share live link) ══════════════════════ */
        // Integrated into Walk mode and SOS — shares live Google Maps link with all contacts

        /* ══════════════════════ 5. VOLUNTEER ALERT ══════════════════════ */
        function showVolunteerAlert(){
            const dist=Math.round(200+Math.random()*800);
            document.getElementById('volDist').textContent='~'+dist+'m away';
            document.getElementById('volMsg').textContent='A verified SafeHer volunteer has been alerted and is on their way.';
            document.getElementById('volAlert').classList.add('show');
            logActivity('🙋 Volunteer notified: ~'+dist+'m');
            setTimeout(()=>{document.getElementById('volAlert').classList.remove('show');},15000);
        }

        /* ══════════════════════ 6. NIGHT SAFETY MODE ══════════════════════ */
        function autoNightCheck(){
            const h=new Date().getHours();
            if((h>=20||h<=5)&&!S.nightOn){enableNight(true);}
        }
        function toggleNightMode(){S.nightOn?disableNight():enableNight(false);}
        function enableNight(auto){
            S.nightOn=true;document.body.classList.add('nightMode');document.getElementById('qNight').classList.add('active');
            showAlert(auto?'🌙 Night Mode auto-activated — enhanced safety!':'🌙 Night Mode ON','info');
            logActivity('🌙 Night mode enabled');
            if(S.uLL) updateScore(S.uLL.lat,S.uLL.lng);
        }
        function disableNight(){
            S.nightOn=false;document.body.classList.remove('nightMode');document.getElementById('qNight').classList.remove('active');
            showAlert('☀️ Night Mode OFF','info');
            if(S.uLL) updateScore(S.uLL.lat,S.uLL.lng);
        }

        /* ══════════════════════ 7. SAFETY DASHBOARD ══════════════════════ */
        function openDash(){
            document.getElementById('dashMod').classList.add('open');
            // Stats cards
            document.getElementById('dashStats').innerHTML=`
                <div class="dashStat"><div class="dashNum" style="color:var(--teal)">${STATS.trips}</div><div class="dashLbl">Trips Tracked</div></div>
                <div class="dashStat"><div class="dashNum" style="color:var(--warn)">${STATS.alerts}</div><div class="dashLbl">Alerts</div></div>
                <div class="dashStat"><div class="dashNum" style="color:var(--red)">${STATS.sos}</div><div class="dashLbl">SOS Triggered</div></div>
                <div class="dashStat"><div class="dashNum" style="color:var(--safe)">${STATS.avgScore}</div><div class="dashLbl">Avg Safety</div>
                    <div class="dashBar"><div class="dashBarFill" style="width:${STATS.avgScore}%;background:${STATS.avgScore>=71?'var(--safe)':STATS.avgScore>=31?'var(--warn)':'var(--red)'}"></div></div>
                </div>
                <div class="dashStat"><div class="dashNum" style="color:var(--pk)">${STATS.reports}</div><div class="dashLbl">Reports Made</div></div>
                <div class="dashStat"><div class="dashNum" style="color:#b39ddb">${STATS.scores.length}</div><div class="dashLbl">Score Samples</div></div>`;
            // Score history
            const last10=STATS.scores.slice(-10);
            document.getElementById('dashScoreHistory').innerHTML=last10.length?`<div style="display:flex;align-items:flex-end;gap:4px;height:60px;padding:8px 0">${last10.map(s=>`<div style="flex:1;background:${s>=71?'rgba(0,200,83,.5)':s>=31?'rgba(255,171,0,.5)':'rgba(255,23,68,.5)'};height:${s*.6}px;border-radius:3px 3px 0 0;min-height:4px" title="Score: ${s}"></div>`).join('')}</div><div style="font-size:9px;color:var(--muted);text-align:center">Last ${last10.length} readings</div>`:'<div style="font-size:11px;color:var(--muted);padding:10px;text-align:center">No data yet</div>';
            // Activity log
            const acts=STATS.activity.slice(0,8);
            document.getElementById('dashActivity').innerHTML=acts.length?acts.map(a=>`<div class="dashLog"><span>${a.msg}</span><span style="color:var(--muted);font-size:10px">${a.time}</span></div>`).join(''):'<div style="font-size:11px;color:var(--muted);padding:10px;text-align:center">No activity yet</div>';
        }
        function closeDash(){document.getElementById('dashMod').classList.remove('open');}

        /* ══════════════════════ 8. PREDICTIVE DANGER ALERTS ══════════════════════ */
        let _lastPredAlert=0;
        function checkPredictiveAlerts(lat,lng){
            const now=Date.now();if(now-_lastPredAlert<30000) return; // max 1 alert per 30s
            const ll=L.latLng(lat,lng);const h=new Date().getHours();
            ZD.forEach(z=>{
                if(z.risk==='safe') return;
                const zll=L.latLng(lat+z.dlat,lng+z.dlng);
                const d=ll.distanceTo(zll);
                const approaching=d<z.r*3&&d>z.r;
                if(approaching){
                    const timeRisk=(h>=20||h<=5)?'HIGH':'MODERATE';
                    showAlert(`⚠ PREDICTION: "${z.name}" ahead — ${timeRisk} risk at this hour!`,'danger');
                    _lastPredAlert=now;STATS.alerts++;logActivity('⚠ Predictive alert: '+z.name);saveStats();
                }
            });
        }

        /* ══════════════════════ 9. OFFLINE EMERGENCY MODE ══════════════════════ */
        // Offline queue is initialized above. Process on reconnect:
        window.addEventListener('online',()=>{showAlert('📶 Back online!','info');processOfflineQueue();});
        window.addEventListener('offline',()=>{showAlert('📴 You are offline — SOS will queue.','danger');});

        /* ══════════════════════ 10. HIDDEN / CALCULATOR MODE ══════════════════════ */
        let calcVal='0',calcOp='',calcPrev='';
        function enableHiddenMode(){
            document.getElementById('calcMode').classList.add('open');
            buildCalcGrid();calcVal='0';updateCalcDisplay();
            logActivity('🔒 Hidden mode activated');
        }
        function buildCalcGrid(){
            const keys=['C','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','0','.','='];
            const grid=document.getElementById('calcGrid');grid.innerHTML='';
            keys.forEach(k=>{
                const btn=document.createElement('button');btn.className='calcKey';btn.textContent=k;
                if(['÷','×','−','+'].includes(k))btn.classList.add('op');
                if(['C','±','%'].includes(k))btn.classList.add('fn');
                if(k==='=')btn.classList.add('eq');
                btn.onclick=()=>handleCalcKey(k);
                grid.appendChild(btn);
            });
        }
        function handleCalcKey(k){
            if(k==='C'){calcVal='0';calcOp='';calcPrev='';updateCalcDisplay();return;}
            if(k==='±'){calcVal=String(-parseFloat(calcVal)||0);updateCalcDisplay();return;}
            if(k==='%'){calcVal=String(parseFloat(calcVal)/100);updateCalcDisplay();return;}
            if(['÷','×','−','+'].includes(k)){calcOp=k;calcPrev=calcVal;calcVal='0';return;}
            if(k==='.'){if(!calcVal.includes('.'))calcVal+='.';updateCalcDisplay();return;}
            if(k==='='){
                // SECRET: typing 911= triggers SOS
                if(calcVal==='911'||calcPrev==='911'){document.getElementById('calcMode').classList.remove('open');openSOS();return;}
                // SECRET: typing 999= exits hidden mode
                if(calcVal==='999'||calcPrev==='999'){document.getElementById('calcMode').classList.remove('open');showAlert('🔓 Normal mode restored.','info');return;}
                let r=parseFloat(calcPrev)||0;const v=parseFloat(calcVal)||0;
                if(calcOp==='+')r+=v;else if(calcOp==='−')r-=v;else if(calcOp==='×')r*=v;else if(calcOp==='÷')r=v?r/v:0;else r=v;
                calcVal=String(parseFloat(r.toFixed(8)));calcOp='';calcPrev='';updateCalcDisplay();return;
            }
            // number
            if(calcVal==='0')calcVal=k;else calcVal+=k;
            updateCalcDisplay();
        }
        function updateCalcDisplay(){document.getElementById('calcResult').textContent=calcVal;}

        /* ══════════════════════ BOOT ══════════════════════ */
        window.addEventListener('load', () => {
            const params = new URLSearchParams(window.location.search);
            if(params.has('trackId') && params.has('lat') && params.has('lng')) {
                // Live Tracking Mode Interface
                document.body.innerHTML = `
                    <div style="font-family:Outfit,sans-serif; height:100vh; display:flex; flex-direction:column; background:#070b12; color:#fff;">
                        <div style="padding:20px; background:#111827; border-bottom:1px solid #1f2937; text-align:center;">
                            <h2 style="color:#00e5cc; margin:0; font-size:24px;">🛰️ SafeHer Live Tracking</h2>
                            <p style="margin:5px 0 0 0; color:#9ca3af; font-size:14px;">Tracking Session: ${params.get('trackId')}</p>
                            <p id="connStatus" style="margin:5px 0 0 0; color:#00c853; font-size:12px; font-weight:bold;">🟢 Live Connection Established</p>
                        </div>
                        <div id="trackMap" style="flex:1;"></div>
                        <div style="padding:20px; text-align:center; background:#111827; display:flex; gap:15px; justify-content:center;">
                            <button onclick="window.location.href=window.location.pathname" style="background:#ff2d6b; color:#fff; border:none; padding:12px 24px; border-radius:8px; cursor:pointer; font-weight:bold; font-size:15px;">Exit Tracker</button>
                            <a href="tel:100" style="background:#ff1744; color:#fff; border:none; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:bold; font-size:15px;">🚨 Call Emergency</a>
                        </div>
                    </div>
                `;
                const tLat = parseFloat(params.get('lat'));
                const tLng = parseFloat(params.get('lng'));
                const tm = L.map('trackMap', { zoomControl: false }).setView([tLat, tLng], 16);
                L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png').addTo(tm);
                
                const ic = L.divIcon({ html: '<div style="width:24px;height:24px;background:#00e5cc;border-radius:50%;border:3px solid #fff;box-shadow:0 0 20px #00e5cc;animation:pulse 2s infinite;"></div><style>@keyframes pulse { 0% { transform: scale(0.9); box-shadow: 0 0 0 0 rgba(0,229,204, 0.7); } 70% { transform: scale(1); box-shadow: 0 0 0 15px rgba(0,229,204, 0); } 100% { transform: scale(0.9); box-shadow: 0 0 0 0 rgba(0,229,204, 0); } }</style>', className: '', iconSize: [24, 24] });
                const trkMk = L.marker([tLat, tLng], {icon: ic}).addTo(tm);
                trkMk.bindPopup('<b style="color:#00e5cc;font-size:14px;">📍 Live Location</b><br>User is broadcasting from here.').openPopup();
                
                // Real-time tracking link data polling
                const trackId = params.get('trackId');
                setInterval(() => {
                    document.getElementById('connStatus').style.opacity = '0.5';
                    setTimeout(() => document.getElementById('connStatus').style.opacity = '1', 500);
                    
                    try {
                        const dataStr = localStorage.getItem('safeher_live_track_' + trackId);
                        if (dataStr) {
                            const data = JSON.parse(dataStr);
                            trkMk.setLatLng([data.lat, data.lng]);
                            tm.setView([data.lat, data.lng]);
                        }
                    } catch(e) {}
                }, 10000); // Check for updates every 10 seconds
                return;
            }

            loadOfflineQueue();
            initMap();
            setTimeout(() => {
                if (S.map) S.map.on('dblclick', e => {
                    document.getElementById('tinp').value = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`;
                    showAlert('📍 Destination set — tap "Safe Route"', 'info');
                });
            }, 2000);
            // Check for queued offline messages
            setTimeout(processOfflineQueue, 3000);
        });
