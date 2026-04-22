<div align="center">
  <h1>🛡️ SafeHer — AI Safety Platform</h1>
  <p><strong>Intelligent, Real-Time Personal Safety Web Application Designed for Women</strong></p>
  <p>
    <a href="#-key-features">Features</a> •
    <a href="#%EF%B8%8F-technology-stack">Tech Stack</a> •
    <a href="#-how-it-works">How It Works</a> •
    <a href="#-installation--setup">Setup</a> •
    <a href="#-roadmap">Roadmap</a>
  </p>
</div>

---

## 📖 Overview

**SafeHer** is a comprehensive, browser-based personal safety platform that bridges the gap between digital monitoring and physical security. Designed to be accessible instantly via a web browser—meaning **no app downloads are required** during critical moments—SafeHer leverages modern web APIs to deliver high-tier security features like predictive danger alerts, cross-device live tracking, and hands-free SOS triggers.

Whether you are walking home late at night or navigating an unfamiliar area, SafeHer acts as your digital guardian.

---

## 🌟 Key Features

### 📡 "Walk With Me" (Cross-Device Guardian Tracking)
Never walk alone. With a single tap, generate a unique tracking link and send it via WhatsApp or SMS to your parents, friends, or guardians. 
* **Live Updates:** Your location is pushed every 10 seconds to the guardian tracking page using an ultra-fast MQTT broker.
* **Deviation Alerts:** The Guardian dashboard alerts monitors if you deviate too far from your path.
* **Session Stats:** Guardians can view your exact coordinates, travel speed, and location history in real-time.

### 🚨 Emergency SOS & Stealth Mode
* **One-Tap SOS:** Instantly surfaces your pre-configured emergency contacts, local police numbers, and a quick-share live location link.
* **Voice-Activated SOS:** A hands-free background listener that waits for the phrase *"HELP HELP"* to trigger an emergency alert automatically.
* **Hidden Calculator Mode:** In threatening situations where someone may force you to open your phone, the app can disguise itself as a standard calculator. Entering `911 =` silently triggers an SOS.

### 🗺️ Intelligent Mapping & Navigation
* **Safe Route Planner:** Uses Open Source Routing Machine (OSRM) to draw the fastest and safest path to your destination on a highly responsive, dark-themed interactive map.
* **Dynamic Safety Score:** Calculates a real-time safety score (0-100) based on your surroundings, time of day, and nearby amenities.
* **Live Police Station Mapping:** Automatically fetches and maps police stations within a 5km radius using the Overpass API, providing 1-tap dialing.
* **Incident Reporting:** Crowdsourced safety. Users can drop pins on the map to report sketchy areas, broken streetlights, or harassment.

### 🛡️ Preventative Safety Tools
* **Fake Call Generator:** Schedule a highly realistic simulated incoming phone call (with a caller ID of your choice) to help you politely escape uncomfortable situations.
* **Audio Guard:** Monitors ambient microphone noise levels for sudden spikes (like shouting), acting as a predictive danger alert.
* **Night Mode Optimization:** Enhances safety score sensitivity for late-night travel while switching to an ultra-dark UI to save battery and reduce screen glare in dark areas.

---

## 🛠️ Technology Stack

SafeHer is built to be lightweight, fast, and highly reliable without relying on heavy backend databases.

* **Frontend:** HTML5, Vanilla JavaScript, CSS3 (Custom properties, Flexbox, CSS Grid)
* **Maps & Geographic Data:** 
  * [Leaflet.js](https://leafletjs.com/) (Interactive mapping)
  * OpenStreetMap & CARTO Dark Matter tiles (Map rendering)
  * Overpass API (Dynamic POI fetching for police stations)
  * OSRM (Open Source Routing Machine for pathfinding)
* **Real-time Communication:** 
  * [MQTT.js](https://github.com/mqttjs/MQTT.js) via HiveMQ public broker (Low-latency telemetry for live tracking)
* **Browser APIs Used:**
  * `navigator.geolocation` (High-accuracy GPS tracking)
  * `SpeechRecognition` (Voice SOS detection)
  * `AudioContext` (Audio Guard decibel monitoring)

---

## 📂 Project Structure

```text
womsafe/
├── index.html       # Main safety platform application
├── style.css        # Styles, themes, and animations for the main application
├── app.js           # Core logic, GPS, mapping, APIs, and features
├── tracker.html     # Dedicated Guardian Tracker interface for parents
├── tracker.css      # Styles for the tracking page
├── tracker.js       # Real-time MQTT receiving and mapping logic
├── README.md        # Project documentation
└── LICENSE          # MIT License
```

---

## 🚀 Installation & Setup

Since this application utilizes advanced browser APIs (like Geolocation and Microphone access), it **must be served over a secure context (HTTPS) or localhost**. Opening the HTML files directly (`file:///`) will result in blocked permissions.

### Running Locally for Development

1. Ensure you have [Node.js](https://nodejs.org/) installed.
2. Clone or download this repository.
3. Open your terminal in the project directory.
4. Start a local server with caching disabled (to see live changes):
   ```bash
   npx -y http-server . -p 3030 -c-1
   ```
5. Open your browser and navigate to: `http://127.0.0.1:3030/index.html`

### 🌐 Hosting for Production (Required for Cross-Device Tracking)

For the **"Walk With Me"** feature to work properly between two different devices (e.g., sending a tracking link from your phone to your parent's phone), the app must be hosted on the public internet.

**Fastest Free Hosting Method (Netlify):**
1. Go to [Netlify Drop](https://app.netlify.com/drop).
2. Drag and drop the entire `womsafe` folder onto the page.
3. Netlify will instantly generate a secure `https://` URL.
4. Share this link with your users. The MQTT broker handles all the real-time data crossing automatically!

---

## 🤝 Contributing

We welcome contributions to make SafeHer better and safer for everyone! If you are a developer, designer, or security expert, please feel free to fork the repository and submit pull requests.

**Ways to contribute:**
- Add more localization (languages).
- Improve the Safety Score algorithm with real-time crime data APIs.
- Enhance the UI/UX for accessibility.
- Create backend endpoints for persistent user accounts.

---

## 📜 License

This project is open-source and available under the [MIT License](LICENSE). You are free to use, modify, and distribute this software, provided that proper credit is given.

---
<div align="center">
  <i>Stay Safe. Stay Connected.</i>
</div>
