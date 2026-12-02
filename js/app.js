const SVG_NS = "http://www.w3.org/2000/svg";
const IDLE_TIMEOUT_MS = 60_000;

const CATEGORY_GROUPS = [
  { id: "all", label: "All" },
  { id: "meeting", label: "Dewan & Mesyuarat", match: /dewan|mesyuarat|banquet|bincang/i },
  { id: "exec", label: "Eksekutif", match: /eksekutif|pengerusi|ceo|chief|presiden|pengarah|cfo/i },
  { id: "admin", label: "Kewangan & Admin", match: /kewangan|sumber manusia|jppa|audit|kaunter|akauntan/i },
  { id: "facility", label: "Surau & Kemudahan", match: /surau|kemudahan|gym|lounge|pantri/i },
  { id: "ops", label: "IT & Operasi", match: /it|jtm|igu|media|spp|operasi|studio|pabx|cetak/i },
  { id: "storage", label: "Stor & Utiliti", match: /stor|utiliti|fail/i },
];

const state = {
  data: null,
  activeMapFloor: 4,
  filterFloor: "all",
  filterCategory: "all",
  searchQuery: "",
  selectedLotId: null,
  zoom: 1,
  panX: 0,
  panY: 0,
  isDragging: false,
  dragStartX: 0,
  dragStartY: 0,
  dragMoved: false,
  idleTimer: null,
  routeAnimFrame: null,
};

const els = {
  resetBtn: document.getElementById("reset-btn"),
  directoryControls: document.getElementById("directory-controls"),
  searchInput: document.getElementById("search-input"),
  clearSearchBtn: document.getElementById("clear-search-btn"),
  floorFilter: document.getElementById("floor-filter"),
  categoryChips: document.getElementById("category-chips"),
  resultsCount: document.getElementById("results-count"),
  lotList: document.getElementById("lot-list"),
  lotDetail: document.getElementById("lot-detail"),
  detailTopBar: document.getElementById("detail-top-bar"),
  backToListBtn: document.getElementById("back-to-list-btn"),
  detailFloorBadge: document.getElementById("detail-floor-badge"),
  detailImageWrap: document.getElementById("detail-image-wrap"),
  detailImage: document.getElementById("detail-image"),
  detailLotNumber: document.getElementById("detail-lot-number"),
  detailCategory: document.getElementById("detail-category"),
  detailName: document.getElementById("detail-name"),
  detailDescription: document.getElementById("detail-description"),
  detailMetaCard: document.getElementById("detail-meta-card"),
  detailHoursRow: document.getElementById("detail-hours-row"),
  detailHours: document.getElementById("detail-hours"),
  detailPhoneRow: document.getElementById("detail-phone-row"),
  detailPhone: document.getElementById("detail-phone"),
  routeDestName: document.getElementById("route-dest-name"),
  routeDestSub: document.getElementById("route-dest-sub"),
  routeSteps: document.getElementById("route-steps"),
  floorSwitcher: document.getElementById("floor-switcher"),
  routeBanner: document.getElementById("route-banner"),
  routeBannerText: document.getElementById("route-banner-text"),
  routeStepBtn: document.getElementById("route-step-btn"),
  zoomInBtn: document.getElementById("zoom-in-btn"),
  zoomOutBtn: document.getElementById("zoom-out-btn"),
  zoomResetBtn: document.getElementById("zoom-reset-btn"),
  mapViewport: document.getElementById("map-viewport"),
  floorMap: document.getElementById("floor-map"),
  floor4Base: document.getElementById("floor-4-base"),
  floor5Base: document.getElementById("floor-5-base"),
  entranceMarker: document.getElementById("entrance-marker"),
  lotsLayer: document.getElementById("lots-layer"),
  routePathBg: document.getElementById("route-path-bg"),
  routePath: document.getElementById("route-path"),
  routePathFlow: document.getElementById("route-path-flow"),
  routeStart: document.getElementById("route-start"),
  routeEndGroup: document.getElementById("route-end-group"),
  routeEndPulse: document.getElementById("route-end-pulse"),
  routeEnd: document.getElementById("route-end"),
  routeTraveler: document.getElementById("route-traveler"),
};

async function init() {
  bindEvents();
  resetIdleTimer();

  try {
    const res = await fetch("data/lots.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    state.activeMapFloor = state.data.kioskFloor || state.data.floors?.[0]?.id || 4;
    buildFloorControls();
    buildCategoryChips();

    // support deep-linking (?end=l4-10)
    const params = new URLSearchParams(window.location.search);
    const endParam = params.get("end");
    if (endParam) {
      const target = state.data.lots.find(
        (l) =>
          l.id.toLowerCase() === endParam.toLowerCase() ||
          l.lotNumber.toLowerCase() === endParam.toLowerCase()
      );
      if (target) {
        state.selectedLotId = target.id;
        state.activeMapFloor = target.floor;
      }
    }

    render();
  } catch (err) {
    els.lotList.innerHTML = `<div class="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">Unable to load <code class="font-mono font-bold">data/lots.json</code>. Please serve this folder over HTTP.</div>`;
    console.error("Failed to load lots.json:", err);
  }
}

function buildFloorControls() {
  const floors = state.data?.floors || [];

  // sidebar horizontal floor filter pills
  els.floorFilter.innerHTML = "";
  els.floorFilter.appendChild(createFilterPill("all", "All Levels"));
  floors.forEach((f) => {
    els.floorFilter.appendChild(createFilterPill(String(f.id), f.label));
  });

  // right-edge vertical floor stack (highest floor on top: l5 above l4)
  els.floorSwitcher.innerHTML = "";
  [...floors].reverse().forEach((f) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.dataset.mapFloor = String(f.id);
    tab.className =
      "floor-tab relative flex h-12 w-12 flex-col items-center justify-center rounded-xl text-xs font-extrabold transition active:scale-95";
    tab.innerHTML = `
      <span>${escapeHtml(f.shortLabel || "L" + f.id)}</span>
      <span class="text-[9px] font-semibold opacity-75">LVL ${f.id}</span>
      <span class="dest-dot hidden absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-blue-600"></span>
    `;
    tab.addEventListener("click", () => {
      state.activeMapFloor = f.id;
      renderMap();
      renderRouteBanner();
      renderDirectionsSteps();
    });
    els.floorSwitcher.appendChild(tab);
  });
}

function buildCategoryChips() {
  els.categoryChips.innerHTML = "";
  CATEGORY_GROUPS.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.category = cat.id;
    btn.textContent = cat.label;
    btn.className =
      "cat-chip shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition active:scale-95";
    btn.addEventListener("click", () => {
      state.filterCategory = cat.id;
      render();
    });
    els.categoryChips.appendChild(btn);
  });
}

function createFilterPill(floorValue, label) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.floor = floorValue;
  btn.textContent = label;
  btn.className =
    "filter-pill flex-1 rounded-xl border px-2 py-2 text-xs font-bold transition active:scale-95";
  btn.addEventListener("click", () => {
    state.filterFloor = floorValue;
    state.selectedLotId = null;
    if (floorValue !== "all") {
      state.activeMapFloor = Number(floorValue);
    }
    syncUrl(null);
    render();
  });
  return btn;
}

function bindEvents() {
  ["pointerdown", "keydown", "input", "wheel"].forEach((evt) => {
    document.addEventListener(evt, resetIdleTimer, { passive: true });
  });

  els.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim();
    els.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
    if (state.selectedLotId) {
      state.selectedLotId = null;
      syncUrl(null);
    }
    render();
  });

  els.clearSearchBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    state.searchQuery = "";
    els.clearSearchBtn.classList.add("hidden");
    render();
  });

  els.backToListBtn.addEventListener("click", () => {
    state.selectedLotId = null;
    syncUrl(null);
    render();
  });

  els.resetBtn.addEventListener("click", resetKiosk);

  // zoom controls
  els.zoomInBtn.addEventListener("click", () => setTransform(state.zoom + 0.3, state.panX, state.panY));
  els.zoomOutBtn.addEventListener("click", () => setTransform(state.zoom - 0.3, state.panX, state.panY));
  els.zoomResetBtn.addEventListener("click", () => setTransform(1, 0, 0));

  // mouse wheel zoom on map canvas
  els.mapViewport.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.18 : -0.18;
      setTransform(state.zoom + delta, state.panX, state.panY);
    },
    { passive: false }
  );

  // pointer drag-to-pan on map canvas
  els.mapViewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    state.isDragging = true;
    state.dragMoved = false;
    state.dragStartX = e.clientX - state.panX;
    state.dragStartY = e.clientY - state.panY;
  });

  window.addEventListener("pointermove", (e) => {
    if (!state.isDragging) return;
    const nextX = e.clientX - state.dragStartX;
    const nextY = e.clientY - state.dragStartY;
    if (Math.abs(nextX - state.panX) > 3 || Math.abs(nextY - state.panY) > 3) {
      state.dragMoved = true;
    }
    setTransform(state.zoom, nextX, nextY);
  });

  window.addEventListener("pointerup", () => {
    state.isDragging = false;
    setTimeout(() => {
      state.dragMoved = false;
    }, 30);
  });
}

function setTransform(zoom, panX, panY) {
  const clampedZoom = Math.max(0.85, Math.min(2.8, Number(zoom.toFixed(2))));
  const maxPan = 420 * clampedZoom;
  state.zoom = clampedZoom;
  state.panX = clampedZoom <= 1 ? Math.max(-180, Math.min(180, panX)) : Math.max(-maxPan, Math.min(maxPan, panX));
  state.panY = clampedZoom <= 1 ? Math.max(-140, Math.min(140, panY)) : Math.max(-maxPan, Math.min(maxPan, panY));
  els.floorMap.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
}

function resetKiosk() {
  state.searchQuery = "";
  state.filterFloor = "all";
  state.filterCategory = "all";
  state.selectedLotId = null;
  state.activeMapFloor = state.data?.kioskFloor || 4;
  els.searchInput.value = "";
  els.clearSearchBtn.classList.add("hidden");
  syncUrl(null);
  setTransform(1, 0, 0);
  render();
}

function resetIdleTimer() {
  clearTimeout(state.idleTimer);
  state.idleTimer = setTimeout(resetKiosk, IDLE_TIMEOUT_MS);
}

function syncUrl(lotId) {
  try {
    const url = new URL(window.location.href);
    if (lotId) {
      url.searchParams.set("start", "lift-lobby-l4");
      url.searchParams.set("end", lotId);
    } else {
      url.searchParams.delete("start");
      url.searchParams.delete("end");
    }
    window.history.replaceState({}, "", url);
  } catch {
    // ignore history errors on restricted origins
  }
}

function getFloorLabel(floorId) {
  const found = state.data?.floors?.find((f) => f.id === floorId);
  return found ? found.label : `Level ${floorId}`;
}

function getZoneClass(lot) {
  const text = `${lot.name} ${lot.category || ""}`;
  if (/dewan|mesyuarat|banquet|bincang/i.test(text)) return "zone-hall";
  if (/surau|gym|lounge|pantri/i.test(text)) return "zone-facility";
  if (/stor|utiliti|fail|pabx|board|system/i.test(text)) return "zone-utility";
  if (/eksekutif|pengerusi|ceo|chief|presiden|pengarah|cfo/i.test(text)) return "zone-exec";
  return "";
}

function getFilteredLots() {
  if (!state.data) return [];
  const q = state.searchQuery.toLowerCase();
  const activeCat = CATEGORY_GROUPS.find((c) => c.id === state.filterCategory);

  return state.data.lots.filter((lot) => {
    if (state.filterFloor !== "all" && lot.floor !== Number(state.filterFloor)) return false;

    if (activeCat && activeCat.match) {
      const hay = `${lot.name} ${lot.category || ""} ${lot.description || ""}`;
      if (!activeCat.match.test(hay)) return false;
    }

    if (!q) return true;
    return (
      lot.lotNumber.toLowerCase().includes(q) ||
      lot.name.toLowerCase().includes(q) ||
      (lot.category && lot.category.toLowerCase().includes(q)) ||
      (lot.description && lot.description.toLowerCase().includes(q))
    );
  });
}

function selectLot(lotId) {
  if (state.dragMoved) return;
  const lot = state.data?.lots.find((l) => l.id === lotId);
  if (!lot) return;

  state.selectedLotId = lot.id;
  state.activeMapFloor = lot.floor;
  syncUrl(lot.id);
  render();
}

function render() {
  renderFilters();
  renderSidebar();
  renderMap();
  renderRouteBanner();
}

function renderFilters() {
  els.floorFilter.querySelectorAll(".filter-pill").forEach((pill) => {
    const active = pill.dataset.floor === state.filterFloor;
    pill.className = `filter-pill flex-1 rounded-xl border px-2 py-2 text-xs font-bold transition active:scale-95 ${
      active
        ? "border-slate-900 bg-slate-900 text-white shadow-sm"
        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100"
    }`;
  });

  els.categoryChips.querySelectorAll(".cat-chip").forEach((chip) => {
    const active = chip.dataset.category === state.filterCategory;
    chip.className = `cat-chip shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition active:scale-95 ${
      active
        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
        : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
    }`;
  });
}

function renderSidebar() {
  const selectedLot = state.data?.lots.find((l) => l.id === state.selectedLotId);

  if (selectedLot) {
    els.directoryControls.classList.add("hidden");
    els.resultsCount.classList.add("hidden");
    els.lotList.classList.add("hidden");
    els.lotDetail.classList.remove("hidden");
    els.lotDetail.classList.add("flex");

    els.detailFloorBadge.textContent = getFloorLabel(selectedLot.floor);
    els.detailLotNumber.textContent = selectedLot.lotNumber;
    els.detailCategory.textContent = selectedLot.category || "";
    els.detailName.textContent = selectedLot.name;
    els.detailDescription.textContent = selectedLot.description || "";

    if (selectedLot.image) {
      els.detailImage.src = selectedLot.image;
      els.detailImage.alt = selectedLot.name;
      els.detailImageWrap.classList.remove("hidden");
      els.detailTopBar.className = "absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3";
    } else {
      els.detailImageWrap.classList.add("hidden");
      els.detailTopBar.className = "flex items-center justify-between border-b border-slate-100 px-4 py-3";
    }

    const hasHours = Boolean(selectedLot.hours);
    const hasPhone = Boolean(selectedLot.phone);
    els.detailHoursRow.classList.toggle("hidden", !hasHours);
    els.detailPhoneRow.classList.toggle("hidden", !hasPhone);
    els.detailMetaCard.classList.toggle("hidden", !hasHours && !hasPhone);
    if (hasHours) els.detailHours.textContent = selectedLot.hours;
    if (hasPhone) els.detailPhone.textContent = selectedLot.phone;

    // populate from -> to directions card
    els.routeDestName.textContent = selectedLot.name;
    els.routeDestSub.textContent = `${getFloorLabel(selectedLot.floor)} • Lot ${selectedLot.lotNumber}`;
    renderDirectionsSteps();
    return;
  }

  els.lotDetail.classList.add("hidden");
  els.lotDetail.classList.remove("flex");
  els.directoryControls.classList.remove("hidden");
  els.resultsCount.classList.remove("hidden");
  els.lotList.classList.remove("hidden");

  const lots = getFilteredLots();
  els.resultsCount.innerHTML = `
    <span>${lots.length} location${lots.length === 1 ? "" : "s"}</span>
    <span class="text-blue-600">Tap to navigate</span>
  `;

  if (lots.length === 0) {
    els.lotList.innerHTML = `<div class="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-medium text-slate-500">No matching lots or rooms found.<br/>Try searching by lot number (e.g. L4-10) or room name.</div>`;
    return;
  }

  els.lotList.innerHTML = "";
  lots.forEach((lot) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className =
      "group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left transition hover:border-blue-500 hover:bg-blue-50/50 active:scale-[0.99]";
    btn.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="mb-0.5 flex items-center gap-1.5">
          <span class="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold text-blue-600">${escapeHtml(lot.lotNumber)}</span>
          <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">LVL ${lot.floor}</span>
        </div>
        <p class="truncate text-[13px] font-bold text-slate-900">${escapeHtml(lot.name)}</p>
        <p class="truncate text-[11px] text-slate-500">${escapeHtml(lot.description || lot.category || "")}</p>
      </div>
      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition group-hover:bg-blue-600 group-hover:text-white">
        <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </span>
    `;
    btn.addEventListener("click", () => selectLot(lot.id));
    els.lotList.appendChild(btn);
  });
}

function renderDirectionsSteps() {
  const lot = state.data?.lots.find((l) => l.id === state.selectedLotId);
  if (!lot) return;

  const kioskFloor = state.data.kioskFloor || 4;
  els.routeSteps.innerHTML = "";

  if (lot.floor === kioskFloor) {
    els.routeSteps.innerHTML = `
      <div class="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-blue-200">
        <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">1</span>
        <span>Follow the highlighted corridor path on ${escapeHtml(getFloorLabel(kioskFloor))} to <strong>${escapeHtml(lot.name)}</strong>.</span>
      </div>
    `;
    return;
  }

  const steps = [
    {
      num: 1,
      floor: kioskFloor,
      text: `Take Lift from ${getFloorLabel(kioskFloor)} Lift Lobby up to ${getFloorLabel(lot.floor)}`,
    },
    {
      num: 2,
      floor: lot.floor,
      text: `Exit Lift on ${getFloorLabel(lot.floor)} & follow route to ${lot.name}`,
    },
  ];

  steps.forEach((step) => {
    const active = state.activeMapFloor === step.floor;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition ${
      active
        ? "bg-white font-bold text-slate-900 shadow-sm ring-2 ring-blue-600"
        : "bg-slate-100 font-medium text-slate-600 hover:bg-white"
    }`;
    btn.innerHTML = `
      <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
        active ? "bg-blue-600 text-white" : "bg-slate-300 text-slate-700"
      }">${step.num}</span>
      <span class="flex-1 leading-snug">${escapeHtml(step.text)}</span>
    `;
    btn.addEventListener("click", () => {
      state.activeMapFloor = step.floor;
      renderMap();
      renderRouteBanner();
      renderDirectionsSteps();
    });
    els.routeSteps.appendChild(btn);
  });
}

function renderMap() {
  if (!state.data) return;

  const selectedLot = state.data.lots.find((l) => l.id === state.selectedLotId);

  // update vertical floating floor buttons
  els.floorSwitcher.querySelectorAll(".floor-tab").forEach((tab) => {
    const floorId = Number(tab.dataset.mapFloor);
    const active = floorId === state.activeMapFloor;
    tab.className = `floor-tab relative flex h-12 w-12 flex-col items-center justify-center rounded-xl text-xs font-extrabold transition active:scale-95 ${
      active
        ? "bg-slate-900 text-white shadow-md"
        : "bg-transparent text-slate-600 hover:bg-slate-100"
    }`;
    const dot = tab.querySelector(".dest-dot");
    if (dot) {
      dot.classList.toggle("hidden", !selectedLot || selectedLot.floor !== floorId);
    }
  });

  // toggle level 4 / level 5 architectural base
  els.floor4Base.classList.toggle("hidden", state.activeMapFloor !== 4);
  els.floor5Base.classList.toggle("hidden", state.activeMapFloor !== 5);

  const kioskFloor = state.data.kioskFloor || 4;
  els.entranceMarker.classList.toggle("hidden", state.activeMapFloor !== kioskFloor);

  // render exact rooms for active floor (with border hidden at every doorway)
  els.lotsLayer.innerHTML = "";
  const floorLots = state.data.lots.filter((l) => l.floor === state.activeMapFloor);
  const floorDoors = floorLots.flatMap((l) => l.doors || []);
  let selectedGroupEl = null;

  floorLots.forEach((lot) => {
    const g = document.createElementNS(SVG_NS, "g");
    const zoneCls = getZoneClass(lot);
    const isSelected = lot.id === state.selectedLotId;
    g.setAttribute(
      "class",
      `lot-group ${zoneCls}${isSelected ? " selected" : ""}`
    );
    g.addEventListener("click", () => selectLot(lot.id));

    // raise hovered lot to the top of the svg layer so adjacent lots never clip its border
    g.addEventListener("mouseenter", () => {
      if (els.lotsLayer.lastElementChild !== g) {
        els.lotsLayer.appendChild(g);
      }
    });
    g.addEventListener("mouseleave", () => {
      if (selectedGroupEl && els.lotsLayer.lastElementChild !== selectedGroupEl) {
        els.lotsLayer.appendChild(selectedGroupEl);
      }
    });

    if (isSelected) selectedGroupEl = g;

    const shape = lot.mapShape;
    let fillEl;
    let vertices;
    let approxW = 60;
    let approxH = 40;

    if (shape.type === "polygon") {
      fillEl = document.createElementNS(SVG_NS, "polygon");
      fillEl.setAttribute("points", shape.points.map(([px, py]) => `${px},${py}`).join(" "));
      vertices = shape.points;
      const xs = shape.points.map((pt) => pt[0]);
      const ys = shape.points.map((pt) => pt[1]);
      approxW = Math.max(...xs) - Math.min(...xs);
      approxH = Math.max(...ys) - Math.min(...ys);
    } else {
      fillEl = document.createElementNS(SVG_NS, "rect");
      fillEl.setAttribute("x", shape.x);
      fillEl.setAttribute("y", shape.y);
      fillEl.setAttribute("width", shape.width);
      fillEl.setAttribute("height", shape.height);
      vertices = [
        [shape.x, shape.y],
        [shape.x + shape.width, shape.y],
        [shape.x + shape.width, shape.y + shape.height],
        [shape.x, shape.y + shape.height],
      ];
      approxW = shape.width;
      approxH = shape.height;
    }
    fillEl.setAttribute("class", "lot-fill");
    g.appendChild(fillEl);

    // wall path with hidden border openings wherever a door sits on an edge
    const wallEl = document.createElementNS(SVG_NS, "path");
    wallEl.setAttribute("d", buildWallPathWithDoorGaps(vertices, floorDoors));
    wallEl.setAttribute("class", "lot-wall");
    g.appendChild(wallEl);

    const titleEl = document.createElementNS(SVG_NS, "title");
    titleEl.textContent = `${lot.lotNumber} — ${lot.name}${lot.description ? " (" + lot.description + ")" : ""}`;
    g.appendChild(titleEl);

    const { x: lx, y: ly } = lot.labelPos;
    const fontSize = approxW < 42 || approxH < 32 ? 6.1 : approxW < 75 ? 7.1 : 8.4;
    const maxCharsPerLine = Math.max(5, Math.floor((approxW - 6) / (fontSize * 0.6)));
    const lines = wrapText(lot.name, maxCharsPerLine, approxH < 34 ? 2 : 3);

    const textEl = document.createElementNS(SVG_NS, "text");
    textEl.setAttribute("x", lx);
    textEl.setAttribute("y", ly);
    textEl.setAttribute("text-anchor", "middle");
    textEl.setAttribute("class", "lot-svg-name");
    textEl.setAttribute("font-size", String(fontSize));

    const lineHeight = fontSize * 1.18;
    const startDy = -((lines.length - 1) * lineHeight) / 2 + fontSize * 0.35;

    lines.forEach((line, idx) => {
      const tspan = document.createElementNS(SVG_NS, "tspan");
      tspan.setAttribute("x", lx);
      tspan.setAttribute("dy", idx === 0 ? String(startDy) : String(lineHeight));
      tspan.textContent = line;
      textEl.appendChild(tspan);
    });

    g.appendChild(textEl);
    els.lotsLayer.appendChild(g);
  });

  // ensure the selected lot always renders on top of neighboring lots
  if (selectedGroupEl && els.lotsLayer.lastElementChild !== selectedGroupEl) {
    els.lotsLayer.appendChild(selectedGroupEl);
  }

  renderRoute();
}

function buildWallPathWithDoorGaps(vertices, doors) {
  const segments = [];
  const count = vertices.length;

  for (let i = 0; i < count; i++) {
    const [x1, y1] = vertices[i];
    const [x2, y2] = vertices[(i + 1) % count];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;

    const ux = dx / len;
    const uy = dy / len;

    // collect door gaps lying along this edge segment
    const gaps = [];
    for (const door of doors) {
      const px = door.x - x1;
      const py = door.y - y1;
      // perpendicular distance from door center to edge line
      const perp = Math.abs(px * uy - py * ux);
      if (perp > 2) continue;

      const proj = px * ux + py * uy;
      const halfW = (door.width || 14) / 2;
      if (proj + halfW <= 0 || proj - halfW >= len) continue;

      // keep tiny corner stubs if door is near a corner
      const gStart = Math.max(0, proj - halfW);
      const gEnd = Math.min(len, proj + halfW);
      if (gEnd > gStart) gaps.push([gStart, gEnd]);
    }

    if (gaps.length === 0) {
      segments.push(`M ${x1},${y1} L ${x2},${y2}`);
      continue;
    }

    // merge overlapping gap intervals and emit only solid wall pieces
    gaps.sort((a, b) => a[0] - b[0]);
    const merged = [gaps[0]];
    for (let g = 1; g < gaps.length; g++) {
      const prev = merged[merged.length - 1];
      if (gaps[g][0] <= prev[1]) {
        prev[1] = Math.max(prev[1], gaps[g][1]);
      } else {
        merged.push(gaps[g]);
      }
    }

    let cursor = 0;
    for (const [gStart, gEnd] of merged) {
      if (gStart - cursor > 0.5) {
        const sx = (x1 + ux * cursor).toFixed(1);
        const sy = (y1 + uy * cursor).toFixed(1);
        const ex = (x1 + ux * gStart).toFixed(1);
        const ey = (y1 + uy * gStart).toFixed(1);
        segments.push(`M ${sx},${sy} L ${ex},${ey}`);
      }
      cursor = gEnd;
    }
    if (len - cursor > 0.5) {
      const sx = (x1 + ux * cursor).toFixed(1);
      const sy = (y1 + uy * cursor).toFixed(1);
      segments.push(`M ${sx},${sy} L ${x2},${y2}`);
    }
  }

  return segments.join(" ");
}

function cancelRouteAnimation() {
  if (state.routeAnimFrame !== null) {
    cancelAnimationFrame(state.routeAnimFrame);
    state.routeAnimFrame = null;
  }
}

function buildRoundedPathD(points, radius = 8) {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]},${points[0][1]}`;
  if (points.length === 2) {
    return `${d} L ${points[1][0]},${points[1][1]}`;
  }

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len2 = Math.hypot(v2x, v2y);

    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 1) {
      d += ` L ${curr[0]},${curr[1]}`;
      continue;
    }

    const startX = curr[0] - (v1x / len1) * r;
    const startY = curr[1] - (v1y / len1) * r;
    const endX = curr[0] + (v2x / len2) * r;
    const endY = curr[1] + (v2y / len2) * r;
    d += ` L ${startX.toFixed(1)},${startY.toFixed(1)} Q ${curr[0]},${curr[1]} ${endX.toFixed(1)},${endY.toFixed(1)}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last[0]},${last[1]}`;
  return d;
}

function positionTravelerAt(pathEl, dist, totalLength) {
  const clamped = Math.max(0, Math.min(totalLength, dist));
  const pt = pathEl.getPointAtLength(clamped);
  const ahead = pathEl.getPointAtLength(Math.min(totalLength, clamped + 2));
  const behind = pathEl.getPointAtLength(Math.max(0, clamped - 2));
  const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
  els.routeTraveler.setAttribute("transform", `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
}

function renderRoute() {
  cancelRouteAnimation();

  const lot = state.data?.lots.find((l) => l.id === state.selectedLotId);
  const points = lot?.waypoints?.[String(state.activeMapFloor)];

  if (!points || points.length < 2) {
    els.routePathBg.classList.add("hidden");
    els.routePath.classList.add("hidden");
    els.routePathFlow.classList.add("hidden");
    els.routeStart.classList.add("hidden");
    els.routeEndGroup.classList.add("hidden");
    els.routeTraveler.classList.add("hidden");
    return;
  }

  const pathD = buildRoundedPathD(points, 8);
  const [startX, startY] = points[0];
  const [endX, endY] = points[points.length - 1];

  els.routePathBg.setAttribute("d", pathD);
  els.routePath.setAttribute("d", pathD);
  els.routePathFlow.setAttribute("d", pathD);
  els.routeStart.setAttribute("cx", startX);
  els.routeStart.setAttribute("cy", startY);
  els.routeEnd.setAttribute("cx", endX);
  els.routeEnd.setAttribute("cy", endY);
  els.routeEndPulse.setAttribute("cx", endX);
  els.routeEndPulse.setAttribute("cy", endY);

  // show path layers before measuring total length
  els.routePathBg.classList.remove("hidden");
  els.routePath.classList.remove("hidden");
  els.routeStart.classList.remove("hidden");
  els.routeTraveler.classList.remove("hidden");
  els.routePathFlow.classList.add("hidden");
  els.routeEndGroup.classList.add("hidden");
  els.routeEndGroup.classList.remove("pop-in");

  const totalLength = els.routePath.getTotalLength();
  if (!totalLength || totalLength <= 0) {
    els.routeEndGroup.classList.remove("hidden");
    return;
  }

  // phase 1: draw path smoothly from start -> destination with leading directional arrow
  const drawDuration = Math.max(550, Math.min(1250, totalLength * 1.45));
  const glideDuration = Math.max(1200, Math.min(2600, totalLength * 3.1));
  const glidePause = 650;

  els.routePathBg.style.strokeDasharray = `${totalLength}`;
  els.routePathBg.style.strokeDashoffset = `${totalLength}`;
  els.routePath.style.strokeDasharray = `${totalLength}`;
  els.routePath.style.strokeDashoffset = `${totalLength}`;

  let phase = "draw";
  let phaseStart = performance.now();

  const step = (now) => {
    const elapsed = now - phaseStart;

    if (phase === "draw") {
      const t = Math.min(1, elapsed / drawDuration);
      // smooth ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const currentDist = totalLength * eased;
      const offset = totalLength - currentDist;

      els.routePathBg.style.strokeDashoffset = `${offset}`;
      els.routePath.style.strokeDashoffset = `${offset}`;
      positionTravelerAt(els.routePath, currentDist, totalLength);

      if (t >= 1) {
        // reveal flowing dashes and pop in the destination beacon
        els.routePathBg.style.strokeDasharray = "none";
        els.routePath.style.strokeDasharray = "none";
        els.routePathFlow.classList.remove("hidden");
        els.routeEndGroup.classList.remove("hidden");
        void els.routeEndGroup.offsetWidth;
        els.routeEndGroup.classList.add("pop-in");

        phase = "pause";
        phaseStart = now;
      }
    } else if (phase === "pause") {
      els.routeTraveler.classList.add("hidden");
      if (elapsed >= glidePause) {
        els.routeTraveler.classList.remove("hidden");
        phase = "glide";
        phaseStart = now;
      }
    } else if (phase === "glide") {
      const t = Math.min(1, elapsed / glideDuration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      positionTravelerAt(els.routePath, totalLength * eased, totalLength);
      if (t >= 1) {
        phase = "pause";
        phaseStart = now;
      }
    }

    state.routeAnimFrame = requestAnimationFrame(step);
  };

  state.routeAnimFrame = requestAnimationFrame(step);
}

function renderRouteBanner() {
  const lot = state.data?.lots.find((l) => l.id === state.selectedLotId);
  if (!lot) {
    els.routeBanner.classList.add("hidden");
    els.routeBanner.classList.remove("flex");
    return;
  }

  els.routeBanner.classList.remove("hidden");
  els.routeBanner.classList.add("flex");
  const kioskFloor = state.data.kioskFloor || 4;

  if (lot.floor === kioskFloor) {
    els.routeBannerText.textContent = `${lot.name} (${lot.lotNumber}) • ${getFloorLabel(lot.floor)}`;
    els.routeStepBtn.classList.add("hidden");
    return;
  }

  if (state.activeMapFloor === kioskFloor) {
    els.routeBannerText.textContent = `Step 1 of 2 • Take Lift to ${getFloorLabel(lot.floor)}`;
    els.routeStepBtn.textContent = `Go to ${getFloorLabel(lot.floor)} →`;
    els.routeStepBtn.classList.remove("hidden");
    els.routeStepBtn.onclick = () => {
      state.activeMapFloor = lot.floor;
      renderMap();
      renderRouteBanner();
      renderDirectionsSteps();
    };
  } else {
    els.routeBannerText.textContent = `Step 2 of 2 • ${lot.name} (${getFloorLabel(lot.floor)})`;
    els.routeStepBtn.textContent = `← View ${getFloorLabel(kioskFloor)} Lift`;
    els.routeStepBtn.classList.remove("hidden");
    els.routeStepBtn.onclick = () => {
      state.activeMapFloor = kioskFloor;
      renderMap();
      renderRouteBanner();
      renderDirectionsSteps();
    };
  }
}

function wrapText(text, maxChars, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.length ? lines : [text.slice(0, maxChars)];
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

init();
