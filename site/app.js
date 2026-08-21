const state = {
  data: [],
  filtered: [],
  selected: null,
};

const $ = (selector) => document.querySelector(selector);
const filters = {
  search: $("#search"),
  source: $("#source"),
  type: $("#type"),
  price: $("#price"),
  status: $("#status"),
  sort: $("#sort"),
};

const formatNumber = (value) => value == null ? "—" : new Intl.NumberFormat("es-CL").format(value);
const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[char]));
const telDisplay = (phone) => phone ? phone.replace(/^\+56(9)(\d{4})(\d{4})$/, "+56 $1 $2 $3") : "Sin teléfono público";

function populateSelect(element, values) {
  [...new Set(values)].sort((a, b) => a.localeCompare(b, "es")).forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    element.append(option);
  });
}

function matchesPrice(item, range) {
  const millions = item.price_clp == null ? null : item.price_clp / 1_000_000;
  if (!range) return true;
  if (range === "unknown") return millions == null;
  if (millions == null) return false;
  if (range === "0-20") return millions <= 20;
  if (range === "20-50") return millions > 20 && millions <= 50;
  if (range === "50-100") return millions > 50 && millions <= 100;
  if (range === "100+") return millions > 100;
  return true;
}

function applyFilters() {
  const term = normalize(filters.search.value);
  state.filtered = state.data.filter((item) => {
    const haystack = normalize([item.title, item.sector, item.commune, item.seller, item.description, item.legal].join(" "));
    const status = filters.status.value;
    return (!term || haystack.includes(term))
      && (!filters.source.value || item.source === filters.source.value)
      && (!filters.type.value || item.type === filters.type.value)
      && matchesPrice(item, filters.price.value)
      && (!status
        || (status === "clear" && item.flags.length === 0)
        || (status === "flagged" && item.flags.length > 0)
        || (status === "phone" && item.phone)
        || (status === "border" && item.distance_km > 50));
  });

  const sorter = filters.sort.value;
  state.filtered.sort((a, b) => {
    if (sorter === "price-asc") return (a.price_clp ?? Infinity) - (b.price_clp ?? Infinity);
    if (sorter === "price-desc") return (b.price_clp ?? -1) - (a.price_clp ?? -1);
    if (sorter === "area-desc") return (b.area_m2 ?? -1) - (a.area_m2 ?? -1);
    if (sorter === "distance") return (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity);
    const score = (item) => (item.phone ? 3 : 0) + (item.flags.length === 0 ? 2 : 0) + (item.image ? 1 : 0);
    return score(b) - score(a);
  });

  renderInventory();
  renderMap();
  $("#result-count").textContent = state.filtered.length;
}

function renderInventory() {
  const inventory = $("#inventory");
  if (!state.filtered.length) {
    inventory.innerHTML = '<div class="empty"><strong>No hay coincidencias.</strong><span>Prueba ampliando el precio o limpiando los filtros.</span></div>';
    return;
  }
  inventory.innerHTML = state.filtered.map((item, index) => `
    <article class="property-row" data-id="${item.id}" tabindex="0" style="animation-delay:${Math.min(index * 28, 280)}ms">
      ${item.image
        ? `<img class="row-image" src="${item.image}" alt="Imagen publicada para ${escapeHtml(item.title)}" loading="lazy" />`
        : `<div class="image-fallback"><span>${escapeHtml(item.sector)}</span></div>`}
      <div class="row-main">
        <div class="row-meta"><span class="source-dot">${escapeHtml(item.source)}</span><span>${escapeHtml(item.sector)}</span><span>${item.distance_km} km aprox.</span></div>
        <h3>${escapeHtml(item.title)}</h3>
        <p class="row-description">${escapeHtml(item.description)}</p>
        <div class="row-tags">
          <span class="tag">${item.area_m2 ? `${formatNumber(item.area_m2)} m²` : "Superficie por confirmar"}</span>
          <span class="tag">${escapeHtml(item.type)}</span>
          ${item.phone ? '<span class="tag">Contacto público</span>' : ""}
          ${item.flags.length ? `<span class="tag warning">${item.flags.length} alerta${item.flags.length > 1 ? "s" : ""}</span>` : ""}
        </div>
      </div>
      <div class="row-price"><strong>${escapeHtml(item.price_label)}</strong><span>${escapeHtml(item.legal)}</span><i class="row-arrow">↗</i></div>
    </article>
  `).join("");

  inventory.querySelectorAll(".property-row").forEach((row) => {
    row.addEventListener("click", () => openDrawer(row.dataset.id));
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openDrawer(row.dataset.id); }
    });
    row.addEventListener("mouseenter", () => highlightPin(row.dataset.id));
    row.addEventListener("mouseleave", () => highlightPin(null));
  });
}

function project(item) {
  const bounds = { west: -72.87, east: -72.35, north: -35.68, south: -36.49 };
  const x = 36 + ((item.lng - bounds.west) / (bounds.east - bounds.west)) * 488;
  const y = 28 + ((bounds.north - item.lat) / (bounds.north - bounds.south)) * 444;
  return { x, y };
}

function renderMap() {
  const center = project({ lat: -36.1326, lng: -72.7906 });
  const pins = state.filtered.map((item) => {
    const point = project(item);
    return `<circle class="map-pin" data-id="${item.id}" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4.6"><title>${escapeHtml(item.title)} · ${escapeHtml(item.price_label)}</title></circle>`;
  }).join("");

  $("#map").innerHTML = `
    <svg viewBox="0 0 560 510" role="img" aria-label="Mapa esquemático de sectores cercanos a Cobquecura">
      <defs><pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path class="map-grid" d="M 48 0 L 0 0 0 48" fill="none" /></pattern></defs>
      <rect width="560" height="510" fill="url(#grid)" />
      <path class="map-coast" d="M0 0H69C77 50 65 84 82 121C95 149 79 181 93 211C110 248 83 285 105 320C124 352 102 394 131 432C145 451 139 483 154 510H0Z" />
      <circle class="map-radius" cx="${center.x}" cy="${center.y}" r="255" />
      <circle class="map-center" cx="${center.x}" cy="${center.y}" r="3" />
      <text class="map-label" x="${center.x + 10}" y="${center.y + 4}">Cobquecura</text>
      <text class="map-label" x="97" y="74">Pelluhue</text>
      <text class="map-label" x="351" y="91">Chanco</text>
      <text class="map-label" x="357" y="332">Quirihue</text>
      <text class="map-label" x="202" y="430">Trehuaco</text>
      ${pins}
    </svg>`;
  $("#map").querySelectorAll(".map-pin").forEach((pin) => pin.addEventListener("click", () => openDrawer(pin.dataset.id)));
}

function highlightPin(id) {
  document.querySelectorAll(".map-pin").forEach((pin) => pin.classList.toggle("active", pin.dataset.id === id));
}

function openDrawer(id) {
  const item = state.data.find((entry) => entry.id === id);
  if (!item) return;
  state.selected = id;
  const phone = item.phone;
  const whatsapp = phone ? phone.replace(/\D/g, "") : null;
  $("#drawer-content").innerHTML = `
    ${item.image ? `<img class="drawer-hero" src="${item.image}" alt="Imagen publicada para ${escapeHtml(item.title)}" />` : `<div class="drawer-fallback">Fotografía no archivada</div>`}
    <div class="drawer-body">
      <span class="drawer-source">${escapeHtml(item.source)}${item.source_ref ? ` · ${escapeHtml(item.source_ref)}` : ""}</span>
      <h2 id="drawer-title">${escapeHtml(item.title)}</h2>
      <p class="drawer-location">${escapeHtml(item.sector)}, ${escapeHtml(item.commune)} · ${item.distance_km} km aprox. desde Cobquecura</p>
      <div class="drawer-price"><strong>${escapeHtml(item.price_label)}</strong><span>${item.area_m2 ? `${formatNumber(item.area_m2)} m²` : "Superficie por confirmar"}</span></div>
      <p class="drawer-description">${escapeHtml(item.description)}</p>
      <div class="facts">
        <div class="fact"><small>Tipo</small><strong>${escapeHtml(item.type)}</strong></div>
        <div class="fact"><small>Vendedor</small><strong>${escapeHtml(item.seller)}</strong></div>
        <div class="fact"><small>Situación informada</small><strong>${escapeHtml(item.legal)}</strong></div>
        <div class="fact"><small>Contacto</small><strong>${escapeHtml(telDisplay(phone))}</strong></div>
        ${item.built_m2 ? `<div class="fact"><small>Construcción</small><strong>${formatNumber(item.built_m2)} m²</strong></div>` : ""}
        <div class="fact"><small>Coordenada</small><strong>Sector aproximado</strong></div>
      </div>
      ${item.flags.length ? `<section class="alerts"><h3>Antes de ofrecer</h3><ul>${item.flags.map((flag) => `<li>${escapeHtml(flag)}</li>`).join("")}</ul></section>` : ""}
      <div class="drawer-actions">
        <a class="source-action" href="${item.source_url}" target="_blank" rel="noopener noreferrer">Ver anuncio original ↗</a>
        ${phone ? `<a class="phone-action" href="tel:${phone}">Llamar ${escapeHtml(telDisplay(phone))}</a><a class="whatsapp-action" href="https://wa.me/${whatsapp}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>` : `<span class="phone-action">Contacto sólo en el portal</span>`}
      </div>
      <p class="drawer-footnote">Datos transcritos del aviso público el 18 de agosto de 2026. Confirmar vigencia, identidad del vendedor y antecedentes legales antes de coordinar pagos o visitas.</p>
    </div>`;
  $("#drawer").classList.add("is-open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#drawer-backdrop").hidden = false;
  document.body.style.overflow = "hidden";
  setTimeout(() => $("#drawer-close").focus(), 50);
}

function closeDrawer() {
  $("#drawer").classList.remove("is-open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#drawer-backdrop").hidden = true;
  document.body.style.overflow = "";
  state.selected = null;
}

async function init() {
  try {
    const response = await fetch("assets/catalogo.json");
    const catalog = await response.json();
    state.data = catalog.properties;
    populateSelect(filters.source, state.data.map((item) => item.source));
    populateSelect(filters.type, state.data.map((item) => item.type));
    $("#metric-total").textContent = state.data.length;
    $("#metric-facebook").textContent = state.data.filter((item) => item.source === "Facebook Marketplace").length;
    $("#metric-phone").textContent = state.data.filter((item) => item.phone).length;
    $("#metric-sectors").textContent = new Set(state.data.map((item) => item.sector)).size;
    applyFilters();
  } catch (error) {
    $("#inventory").innerHTML = '<div class="empty"><strong>No fue posible cargar el catastro.</strong><span>Actualiza la página para volver a intentarlo.</span></div>';
    console.error(error);
  }
}

Object.values(filters).forEach((control) => control.addEventListener(control.type === "search" ? "input" : "change", applyFilters));
$("#filters").addEventListener("reset", () => setTimeout(applyFilters, 0));
document.querySelectorAll(".view-button").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".view-button").forEach((item) => item.classList.toggle("is-active", item === button));
  $("#workspace").classList.toggle("list-only", button.dataset.view === "list");
}));
$("#drawer-close").addEventListener("click", closeDrawer);
$("#drawer-backdrop").addEventListener("click", closeDrawer);
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && state.selected) closeDrawer(); });

init();
