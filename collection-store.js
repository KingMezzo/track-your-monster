/* Local collection repair. Never merges unrelated products based on their names. */
(function (root) {
  "use strict";
  function consolidate(state, identity) {
    const groups = new Map(), aliases = {};
    for (const key of Object.keys(state.cans)) {
      const id = identity(key);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(key);
    }
    let changed = false;
    for (const keys of groups.values()) {
      if (keys.length < 2) continue;
      const target = keys.find(k => k.startsWith("catalog:")) || keys[0];
      const rows = keys.map(k => state.cans[k]).sort((a,b)=>(a.first || 0)-(b.first || 0));
      const latest = rows.slice().sort((a,b) => (b.reviewUpdated || b.last || b.first || 0) - (a.reviewUpdated || a.last || a.first || 0));
      const rating = latest.find(x => x.reviewUpdated || x.rating) || latest[0];
      const dates = rows.map(x => x.first).filter(x => Number.isFinite(x) && x > 0);
      state.cans[target] = {...state.cans[target],
        barcodes:[...new Set(keys.flatMap(k=>[k,...(state.cans[k].barcodes || [])]).filter(code=>/^(?:\d{8}|\d{12,14})$/.test(code)))],
        count:rows.reduce((n,x) => n + (Number(x.count) || 0), 0),
        rating:rating.rating || 0,
        tags:[...new Set(rows.flatMap(x => Array.isArray(x.tags) ? x.tags : []))],
        note:[...new Set(rows.map(x => x.note).filter(Boolean))].join("\n\n"),
        first:dates.length ? Math.min(...dates) : 0,
        last:Math.max(...rows.map(x => x.last || 0)),
        reviewUpdated:Math.max(...rows.map(x => x.reviewUpdated || 0))};
      for (const key of keys) {
        aliases[key] = target;
        if (key !== target) delete state.cans[key];
      }
      changed = true;
    }
    for (const entry of state.log) {
      const target = aliases[entry.ean];
      if (target && target !== entry.ean) {
        if (/^\d{8,14}$/.test(entry.ean) && !entry.barcode) entry.barcode = entry.ean;
        entry.ean = target;
      }
    }
    return {changed, aliases};
  }
  root.MonsterCollectionStore = {consolidate};
  if (typeof module !== "undefined") module.exports = {consolidate};
})(typeof window === "undefined" ? globalThis : window);
