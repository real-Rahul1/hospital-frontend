// ---- Auth guard ----
const token = localStorage.getItem("ambutrack_token");
const hospitalRaw = localStorage.getItem("ambutrack_hospital");
if (!token || !hospitalRaw) {
  window.location.href = "index.html";
}
const hospital = JSON.parse(hospitalRaw);
document.getElementById("hospital-name").textContent = hospital.name;

document.getElementById("logout-btn").addEventListener("click", () => {
  localStorage.removeItem("ambutrack_token");
  localStorage.removeItem("ambutrack_hospital");
  window.location.href = "index.html";
});

// ---- State ----
let drivers = new Map(); // driverId -> driver object (with latest location merged in)
let markers = new Map(); // driverId -> Leaflet marker
let selectedDriverId = null;
let pickedDestination = null; // { lat, lng } chosen by clicking the map
let pickingDestination = false;

// ---- Map setup ----
const map = L.map("map", { zoomControl: true }).setView([22.5726, 88.3639], 12); // default: Kolkata region
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: "&copy; OpenStreetMap contributors",
  maxZoom: 19,
}).addTo(map);

let routeLayer = null;
let destinationMarker = null;

function statusColor(status) {
  switch (status) {
    case "en_route":
      return "#e4483a";
    case "idle":
      return "#f2a93b";
    case "arrived":
      return "#3fbf7f";
    default:
      return "#545d72";
  }
}

function makeIcon(status) {
  const color = statusColor(status);
  return L.divIcon({
    className: "",
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2px solid #0b0e14;box-shadow:0 0 0 2px ${color}55;"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function upsertMarker(driver) {
  const { _id, currentLocation, status } = driver;
  if (!currentLocation || currentLocation.lat == null) return;

  const latlng = [currentLocation.lat, currentLocation.lng];

  if (markers.has(_id)) {
    markers.get(_id).setLatLng(latlng).setIcon(makeIcon(status));
  } else {
    const marker = L.marker(latlng, { icon: makeIcon(status) }).addTo(map);
    marker.on("click", () => selectDriver(_id));
    markers.set(_id, marker);
  }
}

map.on("click", (e) => {
  if (!pickingDestination) return;
  pickedDestination = { lat: e.latlng.lat, lng: e.latlng.lng };

  if (destinationMarker) {
    destinationMarker.setLatLng(e.latlng);
  } else {
    destinationMarker = L.marker(e.latlng, {
      icon: L.divIcon({
        className: "",
        html: `<div style="width:16px;height:16px;border-radius:3px;background:#4c8dff;border:2px solid #0b0e14;"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      }),
    }).addTo(map);
  }

  document.getElementById("destination-picked").classList.remove("hidden");
  document.getElementById("destination-coords").textContent =
    `${pickedDestination.lat.toFixed(5)}, ${pickedDestination.lng.toFixed(5)}`;
  document.getElementById("set-destination-btn").disabled = false;
});

// ---- Roster rendering ----
function renderRoster() {
  const rosterEl = document.getElementById("roster");
  const list = Array.from(drivers.values());

  document.getElementById("stat-total").textContent = list.length;
  document.getElementById("stat-enroute").textContent = list.filter((d) => d.status === "en_route").length;
  document.getElementById("stat-idle").textContent = list.filter((d) => d.status === "idle").length;

  if (list.length === 0) {
    rosterEl.innerHTML = '<div class="roster-empty">No ambulances registered yet.</div>';
    return;
  }

  rosterEl.innerHTML = "";
  list.forEach((driver) => {
    const row = document.createElement("div");
    row.className = "roster-item" + (driver._id === selectedDriverId ? " selected" : "");
    row.innerHTML = `
      <span class="status-dot ${driver.status}"></span>
      <div class="roster-item-info">
        <div class="roster-item-name">${escapeHtml(driver.name)}</div>
        <div class="roster-item-vehicle">${escapeHtml(driver.vehicleNumber)}</div>
      </div>
      <div class="roster-item-speed">${driver.currentLocation?.speedKmph ? Math.round(driver.currentLocation.speedKmph) + " km/h" : "—"}</div>
    `;
    row.addEventListener("click", () => selectDriver(driver._id));
    rosterEl.appendChild(row);
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str || "";
  return div.innerHTML;
}

// ---- Detail panel ----
function selectDriver(driverId) {
  selectedDriverId = driverId;
  pickingDestination = true;
  pickedDestination = null;
  clearDestinationPick();

  const driver = drivers.get(driverId);
  if (!driver) return;

  document.getElementById("dashboard-body").classList.add("panel-open");
  document.getElementById("detail-panel").classList.remove("hidden");

  document.getElementById("detail-name").textContent = driver.name;
  document.getElementById("detail-vehicle").textContent = driver.vehicleNumber;

  const statusPill = document.getElementById("detail-status");
  statusPill.className = `status-pill ${driver.status}`;
  statusPill.textContent = driver.status.replace("_", " ");

  document.getElementById("info-driver").textContent = driver.name;
  document.getElementById("info-contact").textContent = driver.contact || "—";

  updateVitals(driver);
  renderRoster();

  if (driver.currentLocation && driver.currentLocation.lat != null) {
    map.panTo([driver.currentLocation.lat, driver.currentLocation.lng]);
  }

  document.getElementById("complete-trip-btn").classList.toggle("hidden", driver.status !== "en_route");
}

function clearDestinationPick() {
  document.getElementById("destination-picked").classList.add("hidden");
  document.getElementById("destination-label").value = "";
  document.getElementById("set-destination-btn").disabled = true;
  if (destinationMarker) {
    map.removeLayer(destinationMarker);
    destinationMarker = null;
  }
  if (routeLayer) {
    map.removeLayer(routeLayer);
    routeLayer = null;
  }
}

function updateVitals(driver) {
  const loc = driver.currentLocation;
  document.getElementById("vitals-speed").textContent = loc?.speedKmph ? Math.round(loc.speedKmph) : "0";
  document.getElementById("vitals-updated").textContent = loc?.updatedAt
    ? "updated " + timeAgo(loc.updatedAt)
    : "no data yet";
  document.getElementById("info-position").textContent =
    loc && loc.lat != null ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}` : "—";

  const ekgPath = document.getElementById("ekg-path");
  const ekg = document.getElementById("ekg");
  const moving = driver.status === "en_route" && loc?.speedKmph > 0;

  if (moving) {
    ekg.classList.remove("stopped");
    ekgPath.setAttribute("d", "M0,18 L40,18 L52,4 L64,32 L76,18 L120,18 L132,10 L144,26 L156,18 L300,18");
    ekgPath.classList.add("animated");
  } else {
    ekg.classList.add("stopped");
    ekgPath.setAttribute("d", "M0,18 L300,18");
    ekgPath.classList.remove("animated");
  }
}

function timeAgo(dateStr) {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const mins = Math.floor(seconds / 60);
  return `${mins}m ago`;
}

document.getElementById("detail-close").addEventListener("click", () => {
  selectedDriverId = null;
  pickingDestination = false;
  clearDestinationPick();
  document.getElementById("dashboard-body").classList.remove("panel-open");
  document.getElementById("detail-panel").classList.add("hidden");
  renderRoster();
});

// ---- Set destination ----
document.getElementById("set-destination-btn").addEventListener("click", async () => {
  if (!selectedDriverId || !pickedDestination) return;
  const label = document.getElementById("destination-label").value.trim() || "Selected point";
  const btn = document.getElementById("set-destination-btn");
  btn.disabled = true;
  btn.textContent = "Routing…";

  try {
    const data = await api.post("/trips", {
      driverId: selectedDriverId,
      destination: { ...pickedDestination, label },
    });

    showToast(`Route assigned — ${Math.round(data.trip.distanceMeters / 100) / 10} km, ~${Math.round(data.trip.durationSeconds / 60)} min`);

    if (routeLayer) map.removeLayer(routeLayer);
    const latlngs = data.trip.routeGeometry.map(([lng, lat]) => [lat, lng]);
    routeLayer = L.polyline(latlngs, { color: "#4c8dff", weight: 4, opacity: 0.8 }).addTo(map);
    map.fitBounds(routeLayer.getBounds(), { padding: [40, 40] });

    const driver = drivers.get(selectedDriverId);
    if (driver) {
      driver.status = "en_route";
      drivers.set(selectedDriverId, driver);
      selectDriver(selectedDriverId);
    }
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.textContent = "Confirm destination";
    btn.disabled = !pickedDestination;
  }
});

document.getElementById("complete-trip-btn").addEventListener("click", async () => {
  const driver = drivers.get(selectedDriverId);
  if (!driver || !driver.activeTrip) return;
  try {
    await api.patch(`/trips/${driver.activeTrip}/complete`, {});
    showToast("Trip marked as completed");
    driver.status = "idle";
    driver.activeTrip = null;
    drivers.set(selectedDriverId, driver);
    selectDriver(selectedDriverId);
    renderRoster();
  } catch (err) {
    showToast(err.message, true);
  }
});

// ---- Toasts ----
function showToast(message, isError = false) {
  const stack = document.getElementById("toast-stack");
  const toast = document.createElement("div");
  toast.className = "toast";
  if (isError) toast.style.borderLeftColor = "#e4483a";
  toast.textContent = message;
  stack.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}

// ---- Add ambulance modal ----
const addModal = document.getElementById("add-modal");
document.getElementById("add-ambulance-btn").addEventListener("click", () => {
  document.getElementById("add-ambulance-form").reset();
  document.getElementById("driver-link-result").classList.add("hidden");
  document.getElementById("add-modal-submit").classList.remove("hidden");
  addModal.classList.remove("hidden");
});
document.getElementById("add-modal-cancel").addEventListener("click", () => {
  addModal.classList.add("hidden");
  loadDrivers();
});

document.getElementById("add-ambulance-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("driver-name").value.trim();
  const vehicleNumber = document.getElementById("vehicle-number").value.trim();
  const contact = document.getElementById("driver-contact").value.trim();

  try {
    const data = await api.post("/hospitals/drivers", { name, vehicleNumber, contact });
    const resultBox = document.getElementById("driver-link-result");
    resultBox.textContent = `Share this link with the driver: ${data.driverLink}`;
    resultBox.classList.remove("hidden");
    document.getElementById("add-modal-submit").classList.add("hidden");
    loadDrivers();
  } catch (err) {
    showToast(err.message, true);
  }
});

// ---- Load + refresh drivers ----
async function loadDrivers() {
  try {
    const data = await api.get("/hospitals/drivers");
    drivers = new Map(data.drivers.map((d) => [d._id, d]));
    drivers.forEach((d) => upsertMarker(d));
    renderRoster();

    if (selectedDriverId && drivers.has(selectedDriverId)) {
      updateVitals(drivers.get(selectedDriverId));
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---- Socket.io live updates ----
const socket = io(window.APP_CONFIG.SOCKET_URL);

socket.on("connect", () => {
  socket.emit("hospital:join", { hospitalId: hospital.id });
});

socket.on("ambulance:update", (payload) => {
  const driver = drivers.get(payload.driverId);
  if (!driver) {
    // A driver we don't know about yet (e.g. registered in another tab) —
    // refresh the roster from the server.
    loadDrivers();
    return;
  }

  driver.currentLocation = {
    lat: payload.lat,
    lng: payload.lng,
    speedKmph: payload.speedKmph,
    updatedAt: payload.updatedAt,
  };
  driver.status = payload.status;
  drivers.set(payload.driverId, driver);

  upsertMarker(driver);
  renderRoster();

  if (selectedDriverId === payload.driverId) {
    updateVitals(driver);
  }
});

loadDrivers();
