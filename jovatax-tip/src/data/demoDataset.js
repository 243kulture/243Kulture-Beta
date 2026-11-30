// @ts-check

/** Marque un jeu de données comme démo (ne pas traiter comme dossier fiscal réel). */
export function tagDemoItem(item) {
  return { ...item, dataset: "demo" };
}

/** @param {any[]} items */
export function tagDemoDataset(items) {
  return items.map(tagDemoItem);
}

/** @param {any} item */
export function isDemoItem(item) {
  return item?.dataset === "demo";
}
