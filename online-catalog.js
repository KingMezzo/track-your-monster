(function () {
  "use strict";
  const KEY = "monsterTracker.catalog.v1";
  const IMAGES = "monster-catalog-images-v1";
  const base = (window.MonsterConfig?.apiBase || "").replace(/\/$/, "");
  const catalog = window.MonsterCatalog;
  let started;
  let status = "Gespeicherter Katalog";
  let snapshot = false;
  window.MonsterCatalogArchive = Object.create(null);
  window.MonsterSharedBarcodes = Object.create(null);

  function announce(text) {
    status = text;
    if (typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("monster:catalog", { detail: { status } }));
    }
  }
  function validate(value) {
    if (!value || value.schemaVersion !== 1 || typeof value.revision !== "string" ||
        !Array.isArray(value.products) || !value.products.length || value.products.length > 5000 ||
        !Array.isArray(value.barcodes) || value.barcodes.length > 100000) throw Error("Invalid catalog");
    const ids = new Set();
    for (const p of value.products) {
      if (!p || typeof p.id !== "string" || !/^[a-z0-9-]{1,100}$/.test(p.id) || ids.has(p.id) ||
          (p.rarity !== undefined && !["", "common", "bombastic", "legendary"].includes(p.rarity)) ||
          typeof p.name !== "string" || typeof p.sub !== "string" ||
          typeof p.line !== "string" || typeof p.active !== "boolean" ||
          !/^#[0-9a-f]{3,8}$/i.test(p.accent) || !Array.isArray(p.aliases) ||
          !p.aliases.every(a => typeof a === "string") ||
          !Number.isFinite(p.ml) || p.ml < 0 || !Number.isFinite(p.mg) || p.mg < 0 ||
          typeof p.image !== "string" || !/^\/api\/files\/catalog_products\/[a-z0-9]+\/[a-zA-Z0-9_.-]+$/.test(p.image)) {
        throw Error("Invalid product");
      }
      ids.add(p.id);
    }
    const barcodes = new Set();
    for (const b of value.barcodes) {
      if (!b || typeof b.barcode !== "string" || !/^\d{8,14}$/.test(b.barcode) ||
          !ids.has(b.catalogId) || barcodes.has(b.barcode.padStart(14, "0"))) throw Error("Invalid barcode");
      barcodes.add(b.barcode.padStart(14, "0"));
    }
    return value;
  }
  function apply(value) {
    const next = value.products.map(p => ({
      ...p, image: base + p.image, catalogId: p.id,
      ean: "catalog:" + p.id, source: "catalog", identificationVersion: 2
    }));
    // Preserve removed products for existing local collection references.
    const archive = window.MonsterCatalogArchive;
    for (const p of catalog) archive[p.id] = p;
    for (const p of next) archive[p.id] = p;
    catalog.splice(0, catalog.length, ...next.filter(p => p.active));
    const mappings = Object.create(null);
    for (const b of value.barcodes) mappings[b.barcode.padStart(14, "0")] = b.catalogId;
    window.MonsterSharedBarcodes = mappings;
    snapshot = true;
  }
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (stored && stored.apiBase === base) apply(validate(stored.snapshot));
  } catch (_) { /* bundled catalog remains available */ }

  async function cacheImages(value) {
    if (!window.caches) return;
    try {
      const cache = await window.caches.open(IMAGES);
      // Limit concurrent requests; one missing image must not abort the catalog.
      const urls = value.products.map(p => base + p.image);
      for (let i = 0; i < urls.length; i += 4) {
        await Promise.allSettled(urls.slice(i, i + 4).map(async url => {
          if (await cache.match(url)) return;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 8000);
          try {
            const response = await fetch(url, { credentials: "omit", signal: controller.signal });
            if (response.ok && response.headers.get("content-type")?.startsWith("image/")) {
              await cache.put(url, response);
            }
          } finally { clearTimeout(timer); }
        }));
      }
    } catch (_) { /* image placeholder or bundled image remains usable */ }
  }
  async function refresh() {
    if (!base) return;
    announce("Katalog wird aktualisiert …");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(base + "/api/tym/catalog", {
        signal: controller.signal, credentials: "omit", cache: "no-store"
      });
      if (!response.ok) throw Error("Catalog unavailable");
      const value = validate(await response.json());
      // A single atomic storage write before replacing the in-memory catalog.
      localStorage.setItem(KEY, JSON.stringify({ apiBase: base, snapshot: value }));
      apply(value);
      announce("Katalog aktuell");
      await cacheImages(value);
    } catch (_) {
      announce("Katalog nicht erreichbar – gespeicherter Stand wird verwendet.");
    } finally { clearTimeout(timer); }
  }
  window.MonsterOnlineCatalog = {
    start() { return started || (started = refresh()); },
    get status() { return status; },
    get hasSnapshot() { return snapshot; }
  };
})();
