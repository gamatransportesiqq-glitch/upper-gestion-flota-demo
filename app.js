const STORAGE_KEY = "upper-fleet-v1";
const vehicles = [
  { id: "spr-01", name: "Mercedes-Benz Sprinter 515", plate: "LP-TR-24", seats: 19, driver: "Carlos Araya" },
  { id: "spr-02", name: "Mercedes-Benz Sprinter 416", plate: "LP-VN-18", seats: 15, driver: "Daniela Rojas" },
  { id: "spr-03", name: "Mercedes-Benz Sprinter 515", plate: "LP-KD-07", seats: 19, driver: "Jorge Castillo" },
  { id: "van-04", name: "Van pasajeros", plate: "LP-HJ-52", seats: 12, driver: "Paula González" },
  { id: "spr-05", name: "Mercedes-Benz Sprinter 416", plate: "LP-MC-31", seats: 15, driver: "Luis Paredes" }
];
const today = new Date();
const todayISO = localDate(today);
const sampleTrips = [
  { id: "UP-2401", client: "Minera del Norte", origin: "Iquique", destination: "Faena Collahuasi", date: todayISO, time: "05:45", passengers: 12, vehicleId: "spr-01", status: "En ruta" },
  { id: "UP-2402", client: "Servicios Andinos", origin: "Antofagasta", destination: "Iquique", date: todayISO, time: "08:30", passengers: 8, vehicleId: "spr-02", status: "Programado" },
  { id: "UP-2403", client: "Minera del Norte", origin: "Iquique", destination: "Antofagasta", date: todayISO, time: "14:00", passengers: 6, vehicleId: null, status: "Pendiente" }
];
let trips = loadTrips();
let activeView = "overview";
let activeFilter = "Todos";
let gpsWatchId = null;
let gpsPoint = null;
let toastTimer;

function localDate(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function loadTrips() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : sampleTrips;
}

function saveTrips() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
  render();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function vehicleById(id) {
  return vehicles.find(vehicle => vehicle.id === id);
}

function formatDate(dateString, options = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("es-CL", options).format(new Date(`${dateString}T12:00:00`));
}

function statusClass(status) {
  return {
    "En ruta": "status-en-ruta",
    "Programado": "status-programado",
    "Pendiente": "status-pendiente",
    "Finalizado": "status-finalizado"
  }[status] || "status-programado";
}

function statusBadge(status) {
  return `<span class="status ${statusClass(status)}">${escapeHTML(status)}</span>`;
}

function routeCell(trip) {
  return `<div class="route-cell"><span class="route-glyph">↗</span><div><div class="route-name">${escapeHTML(trip.origin)} → ${escapeHTML(trip.destination)}</div><div class="route-client">${escapeHTML(trip.client)} · ${escapeHTML(trip.id)}</div></div></div>`;
}

function vehicleCell(trip) {
  const vehicle = vehicleById(trip.vehicleId);
  return `<div class="vehicle-cell"><i class="vehicle-dot ${vehicle ? "" : "unassigned"}"></i>${vehicle ? escapeHTML(vehicle.name.replace("Mercedes-Benz ", "")) : "Sin asignar"}</div>`;
}

function vehicleOptions(trip) {
  const busyIds = new Set(trips
    .filter(other => other.id !== trip.id && other.date === trip.date && other.vehicleId && ["En ruta", "Programado"].includes(other.status))
    .map(other => other.vehicleId));
  const options = vehicles.map(vehicle => {
    const busy = busyIds.has(vehicle.id);
    const selected = trip.vehicleId === vehicle.id ? "selected" : "";
    const disabled = busy && !selected ? "disabled" : "";
    return `<option value="${vehicle.id}" ${selected} ${disabled}>${escapeHTML(vehicle.name)} · ${escapeHTML(vehicle.plate)}${busy && !selected ? " (asignada)" : ""}</option>`;
  }).join("");
  return `<select class="select-vehicle" data-assign-trip="${escapeHTML(trip.id)}" aria-label="Asignar vehículo a ${escapeHTML(trip.id)}"><option value="">Asignar van</option>${options}</select>`;
}

function tripRow(trip, controls = false) {
  const rowStatus = controls
    ? `<select class="select-vehicle" data-status-trip="${escapeHTML(trip.id)}" aria-label="Estado de ${escapeHTML(trip.id)}">${["Pendiente", "Programado", "En ruta", "Finalizado"].map(status => `<option ${status === trip.status ? "selected" : ""}>${status}</option>`).join("")}</select>`
    : statusBadge(trip.status);
  return `<tr>
    <td>${escapeHTML(trip.time)}</td>
    <td>${routeCell(trip)}</td>
    <td>${escapeHTML(trip.passengers)} pax</td>
    <td>${controls ? vehicleOptions(trip) : vehicleCell(trip)}</td>
    <td>${rowStatus}</td>
  </tr>`;
}

function tripsTable(items, controls = false) {
  if (!items.length) return `<div class="empty-state">No hay viajes para mostrar. Puedes programar un traslado nuevo.</div>`;
  return `<div class="table-wrap"><table><thead><tr>
    <th>Hora</th><th>Ruta / empresa</th><th>Pasajeros</th><th>Vehículo</th><th>Estado</th>
  </tr></thead><tbody>${items.map(trip => tripRow(trip, controls)).join("")}</tbody></table></div>`;
}

function pageHeading(kicker, title, subtitle, action = true) {
  return `<div class="page-heading"><div><span class="eyebrow">${kicker}</span><h1>${title}</h1><p class="subtitle">${subtitle}</p></div>
    <div class="heading-actions">${action ? `<span class="date-pill">▦ &nbsp;${formatDate(todayISO, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span><button class="button button-primary" data-new-trip>+ Programar viaje <span>→</span></button>` : ""}</div></div>`;
}

function overviewView() {
  const todayTrips = trips.filter(trip => trip.date === todayISO);
  const inRoute = todayTrips.filter(trip => trip.status === "En ruta").length;
  const assignedToday = new Set(todayTrips
    .filter(trip => trip.status !== "Finalizado")
    .map(trip => trip.vehicleId)
    .filter(Boolean)).size;
  const upcoming = todayTrips.filter(trip => trip.status !== "Finalizado").slice().sort((a, b) => a.time.localeCompare(b.time));
  const activeTrip = todayTrips.find(trip => trip.status === "En ruta") || todayTrips.find(trip => trip.status === "Programado");
  return `${pageHeading("CENTRO DE OPERACIONES", "Buenos días, equipo 👋", "Aquí está el resumen de los traslados de Upper para hoy.")}
    <div class="notice"><span class="notice-icon">i</span><div><strong>Prototipo inicial:</strong> las solicitudes y asignaciones se guardan en este dispositivo. Para coordinar en varios teléfonos y compartir GPS en vivo se necesita conectar un servidor.</div></div>
    <div class="stats-grid">
      <article class="stat-card"><div class="stat-top"><span>Viajes de hoy</span><span class="stat-icon">↗</span></div><div class="stat-value">${todayTrips.length}<small>servicios</small></div><div class="stat-foot"><span class="positive">${inRoute} en ruta</span> · ${todayTrips.filter(t => t.status === "Pendiente").length} por asignar</div></article>
      <article class="stat-card"><div class="stat-top"><span>Pasajeros</span><span class="stat-icon">♙</span></div><div class="stat-value">${todayTrips.reduce((sum, trip) => sum + Number(trip.passengers), 0)}<small>personas</small></div><div class="stat-foot">En solicitudes de hoy</div></article>
      <article class="stat-card"><div class="stat-top"><span>Vehículos activos</span><span class="stat-icon">▰</span></div><div class="stat-value">${assignedToday}<small>de ${vehicles.length} unidades</small></div><div class="stat-foot">Asignados a servicios de hoy</div></article>
      <article class="stat-card"><div class="stat-top"><span>Flota disponible</span><span class="stat-icon">✓</span></div><div class="stat-value">${vehicles.length - assignedToday}<small>unidades</small></div><div class="stat-foot">Sprinter y vans de pasajeros</div></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-header"><div><div class="panel-title">Próximos viajes</div><div class="panel-caption">Servicios programados para hoy</div></div><button class="text-link" data-view="trips">Ver todos →</button></div>
        ${tripsTable(upcoming)}
      </section>
      <section class="panel route-panel">
        <div class="panel-header"><div><div class="panel-title">Vista de ruta</div><div class="panel-caption">Seguimiento operativo</div></div><span class="status ${activeTrip ? statusClass(activeTrip.status) : "status-finalizado"}">${activeTrip ? "En seguimiento" : "Sin viajes activos"}</span></div>
        <div class="route-map" role="img" aria-label="Ilustración esquemática de una ruta entre Iquique y Collahuasi">
          <span class="map-label iquique">Iquique</span><span class="map-label collahuasi">Collahuasi</span><span class="map-route"></span><i class="map-point start"></i><i class="map-point end"></i><span class="map-van">▰</span><span class="map-caption">Esquema, no es un mapa GPS</span>
        </div>
        <div class="route-summary"><div class="route-summary-top"><div><strong>${activeTrip ? `${escapeHTML(activeTrip.origin)} → ${escapeHTML(activeTrip.destination)}` : "Próximo servicio"}</strong><p>${activeTrip ? `${escapeHTML(activeTrip.id)} · ${escapeHTML(vehicleById(activeTrip.vehicleId)?.driver || "Vehículo por asignar")}` : "No hay viajes activos"}</p></div><div class="route-distance"><strong>Ruta norte</strong><span>Servicio Upper</span></div></div><div class="route-progress"><span></span></div><div class="route-meta"><span>Control de traslados</span><span>${activeTrip ? `${activeTrip.passengers} pasajeros` : "Programación diaria"}</span></div></div>
      </section>
    </div>
    <div class="section-heading"><h2>Programación del día</h2><span>${formatDate(todayISO)} · ${todayTrips.length} servicios</span></div>
    <section class="panel trip-list-panel">${tripsTable(todayTrips)}</section>`;
}

function tripsView() {
  const filters = ["Todos", "Pendiente", "Programado", "En ruta", "Finalizado"];
  const filtered = trips.filter(trip => activeFilter === "Todos" || trip.status === activeFilter)
    .slice().sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  return `${pageHeading("PLANIFICACIÓN", "Viajes", "Registra solicitudes y asigna una unidad para cada servicio.")}
    <div class="filter-bar">${filters.map(filter => `<button class="filter-chip ${filter === activeFilter ? "active" : ""}" data-filter="${filter}">${filter}${filter === "Todos" ? ` (${trips.length})` : ` (${trips.filter(trip => trip.status === filter).length})`}</button>`).join("")}</div>
    <section class="panel trip-list-panel">${tripsTable(filtered, true)}</section>
    <div class="storage-note"><span>i</span><div><strong>Coordinación:</strong> asigna la van adecuada y actualiza el estado desde esta tabla. La asignación se guarda localmente en este prototipo.</div></div>`;
}

function vehiclesView() {
  return `${pageHeading("RECURSOS", "Flota", "Unidades disponibles para los traslados de pasajeros.")}
    <div class="notice"><span class="notice-icon">i</span><div>Información de vehículos de ejemplo. Capacidad y patentes deben confirmarse antes de operar.</div></div>
    <div class="vehicle-grid">${vehicles.map(vehicle => {
      const currentTrip = trips.find(trip => trip.vehicleId === vehicle.id && ["En ruta", "Programado"].includes(trip.status));
      const state = currentTrip ? currentTrip.status === "En ruta" ? "En ruta" : "Asignada" : "Disponible";
      const stateClass = currentTrip?.status === "En ruta" ? "status-en-ruta" : currentTrip ? "status-programado" : "status-finalizado";
      return `<article class="vehicle-card"><div class="vehicle-card-top"><span class="vehicle-symbol">▰</span><span class="status ${stateClass}">${state}</span></div><h3>${escapeHTML(vehicle.name)}</h3><div class="vehicle-subtitle">${escapeHTML(vehicle.plate)}</div><div class="vehicle-detail"><span>Capacidad referencial</span><strong>${vehicle.seats} pasajeros</strong></div><div class="vehicle-detail"><span>Conductor</span><strong>${escapeHTML(vehicle.driver)}</strong></div>${currentTrip ? `<div class="vehicle-detail"><span>Servicio</span><strong>${escapeHTML(currentTrip.id)} · ${escapeHTML(currentTrip.destination)}</strong></div>` : ""}</article>`;
    }).join("")}</div>`;
}

function driverView() {
  const trip = trips.find(item => item.status === "En ruta") || trips.find(item => item.status === "Programado" && item.vehicleId);
  const vehicle = trip ? vehicleById(trip.vehicleId) : null;
  return `${pageHeading("HERRAMIENTAS DE CONDUCCIÓN", "Vista conductor", "Consulta tu servicio y activa el GPS desde el teléfono asignado.", false)}
    <section class="panel driver-card">
      <div class="driver-route"><span class="eyebrow">SERVICIO ASIGNADO</span><h2>${trip ? `${escapeHTML(trip.origin)} → ${escapeHTML(trip.destination)}` : "Sin servicio asignado"}</h2><p>${trip ? `${escapeHTML(trip.id)} · ${formatDate(trip.date, { day: "numeric", month: "long" })} · salida ${escapeHTML(trip.time)}` : "El coordinador aún no ha asignado un viaje a este vehículo."}</p>
        <div class="driver-milestones"><div class="milestone"><i class="milestone-dot"></i><div><strong>${trip ? escapeHTML(trip.origin) : "Origen"}</strong><small>Punto de salida</small></div></div><div class="milestone"><i class="milestone-dot"></i><div><strong>${trip ? escapeHTML(trip.destination) : "Destino"}</strong><small>${trip ? `${trip.passengers} pasajeros · ${escapeHTML(vehicle?.name || "Unidad por confirmar")}` : "Esperando asignación"}</small></div></div></div>
        ${trip ? `<span class="status ${statusClass(trip.status)}">${escapeHTML(trip.status)}</span>` : ""}
      </div>
      <aside class="driver-control"><h3>Ubicación del dispositivo</h3><p>Al activarlo, el navegador solicitará permiso para acceder al GPS de este teléfono.</p><div id="gps-status" class="gps-status"><i></i><span>GPS desactivado</span></div><div id="gps-coordinates" class="gps-coordinates">${gpsPoint ? `${gpsPoint.latitude.toFixed(5)}, ${gpsPoint.longitude.toFixed(5)} · precisión ±${Math.round(gpsPoint.accuracy)} m` : "Sin coordenadas"}</div><button class="button button-primary" id="gps-toggle">${gpsWatchId === null ? "Activar GPS" : "Detener GPS"} <span>⌖</span></button></aside>
    </section>
    <div class="storage-note"><span>i</span><div><strong>Importante:</strong> el GPS de esta versión solo se muestra en este dispositivo. No transmite la ubicación al coordinador. La ubicación se solicita únicamente cuando el conductor pulsa “Activar GPS”.</div></div>`;
}

function render() {
  const content = document.getElementById("app-content");
  const views = { overview: overviewView, trips: tripsView, vehicles: vehiclesView, driver: driverView };
  content.innerHTML = views[activeView]();
  document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.view === activeView));
  document.getElementById("breadcrumb-current").textContent = {
    overview: "Resumen", trips: "Viajes", vehicles: "Flota", driver: "Vista conductor"
  }[activeView];
  document.getElementById("trip-count").textContent = trips.length;
  syncGpsDisplay();
}

function setView(view) {
  if (activeView === "driver" && view !== "driver") stopGps();
  activeView = view;
  render();
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function syncGpsDisplay() {
  const status = document.getElementById("gps-status");
  const button = document.getElementById("gps-toggle");
  const coordinates = document.getElementById("gps-coordinates");
  if (!status || !button || !coordinates) return;
  status.classList.toggle("active", gpsWatchId !== null);
  status.querySelector("span").textContent = gpsWatchId !== null ? "GPS activo en este dispositivo" : "GPS desactivado";
  button.innerHTML = `${gpsWatchId === null ? "Activar GPS" : "Detener GPS"} <span>⌖</span>`;
  coordinates.textContent = gpsPoint
    ? `${gpsPoint.latitude.toFixed(5)}, ${gpsPoint.longitude.toFixed(5)} · precisión ±${Math.round(gpsPoint.accuracy)} m`
    : "Sin coordenadas";
}

function startGps() {
  if (!("geolocation" in navigator)) {
    showToast("Este navegador no ofrece acceso a geolocalización.");
    return;
  }
  if (!window.isSecureContext) {
    showToast("El GPS requiere HTTPS o localhost.");
    return;
  }
  gpsWatchId = navigator.geolocation.watchPosition(position => {
    gpsPoint = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy
    };
    syncGpsDisplay();
  }, error => {
    stopGps();
    const messages = {
      1: "Permiso de ubicación denegado.",
      2: "No se pudo determinar la ubicación.",
      3: "Se agotó el tiempo para obtener ubicación."
    };
    showToast(messages[error.code] || "No se pudo iniciar el GPS.");
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
  syncGpsDisplay();
  showToast("GPS activado en este dispositivo.");
}

function stopGps() {
  if (gpsWatchId !== null && "geolocation" in navigator) navigator.geolocation.clearWatch(gpsWatchId);
  gpsWatchId = null;
  syncGpsDisplay();
}

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    setView(viewButton.dataset.view);
    return;
  }
  if (event.target.closest("[data-new-trip]")) {
    const form = document.getElementById("trip-form");
    form.elements.date.value = todayISO;
    document.getElementById("trip-dialog").showModal();
    return;
  }
  if (event.target.closest("[data-close-dialog]")) {
    document.getElementById("trip-dialog").close();
    return;
  }
  const filter = event.target.closest("[data-filter]");
  if (filter) {
    activeFilter = filter.dataset.filter;
    render();
    return;
  }
  if (event.target.closest("#gps-toggle")) {
    if (gpsWatchId === null) startGps();
    else {
      stopGps();
      showToast("GPS detenido.");
    }
  }
});

document.addEventListener("change", event => {
  const assignSelect = event.target.closest("[data-assign-trip]");
  if (assignSelect) {
    const trip = trips.find(item => item.id === assignSelect.dataset.assignTrip);
    if (!trip) return;
    trip.vehicleId = assignSelect.value || null;
    if (trip.vehicleId && trip.status === "Pendiente") trip.status = "Programado";
    saveTrips();
    showToast(trip.vehicleId ? "Vehículo asignado al viaje." : "Asignación de vehículo eliminada.");
    return;
  }
  const statusSelect = event.target.closest("[data-status-trip]");
  if (statusSelect) {
    const trip = trips.find(item => item.id === statusSelect.dataset.statusTrip);
    if (!trip) return;
    if (statusSelect.value === "En ruta" && !trip.vehicleId) {
      render();
      showToast("Asigna un vehículo antes de iniciar el viaje.");
      return;
    }
    trip.status = statusSelect.value;
    saveTrips();
    showToast("Estado del viaje actualizado.");
  }
});

document.getElementById("trip-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const trip = {
    id: `UP-${String(Date.now()).slice(-6)}`,
    client: String(values.get("client")).trim(),
    origin: String(values.get("origin")),
    destination: String(values.get("destination")),
    date: String(values.get("date")),
    time: String(values.get("time")),
    passengers: Number(values.get("passengers")),
    vehicleId: null,
    status: "Pendiente"
  };
  if (trip.origin === trip.destination) {
    showToast("El origen y el destino deben ser distintos.");
    return;
  }
  trips.unshift(trip);
  saveTrips();
  document.getElementById("trip-dialog").close();
  form.reset();
  showToast("Solicitud de traslado registrada.");
});

window.addEventListener("storage", event => {
  if (event.key === STORAGE_KEY && event.newValue) {
    trips = JSON.parse(event.newValue);
    render();
  }
});

render();
