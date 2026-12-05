// @ts-check

/**
 * Affichage monétaire honnête : missing ≠ 0 €.
 * Ne modifie pas les formules fiscales — uniquement présentation.
 */

/** @typedef {"missing"|"impossible"|"partial"|"calculated"|"realZero"} MoneyResultKind */

/**
 * @param {unknown} n
 * @returns {n is number}
 */
export function isFiniteNumber(n) {
  return typeof n === "number" && Number.isFinite(n);
}

/**
 * Vrai zéro calculé (0) vs absence de donnée.
 * @param {unknown} n
 */
export function moneyKind(n) {
  if (n == null || n === "" || (typeof n === "number" && Number.isNaN(n))) return /** @type {const} */ ("missing");
  if (!isFiniteNumber(n)) return /** @type {const} */ ("missing");
  if (n === 0) return /** @type {const} */ ("realZero");
  return /** @type {const} */ ("amount");
}

/**
 * @param {unknown} n
 * @param {{ maximumFractionDigits?: number, minimumFractionDigits?: number, missingLabel?: string }} [opts]
 * @returns {{ kind: "missing"|"realZero"|"amount", text: string, value: number|null }}
 */
export function formatMoney(n, opts = {}) {
  const missingLabel = opts.missingLabel ?? "Info manquante";
  const kind = moneyKind(n);
  if (kind === "missing") {
    return { kind: "missing", text: missingLabel, value: null };
  }
  const value = /** @type {number} */ (n);
  const text = new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: opts.maximumFractionDigits ?? 2,
    minimumFractionDigits: opts.minimumFractionDigits ?? (opts.maximumFractionDigits === 0 ? 0 : 2),
  }).format(value);
  return { kind: value === 0 ? "realZero" : "amount", text, value };
}

/**
 * Formatteurs compatibles avec l’ancien `eur` / `eur0`, sans coercition `|| 0`.
 * @param {unknown} n
 */
export function eurSafe(n) {
  return formatMoney(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).text;
}

/**
 * @param {unknown} n
 */
export function eur0Safe(n) {
  return formatMoney(n, { maximumFractionDigits: 0, minimumFractionDigits: 0 }).text;
}

/**
 * État résultat fiscal pour l’UI (pas une recalculation).
 * @param {{
 *   confidenceStatus?: string|null,
 *   amount?: unknown,
 *   hasInputs?: boolean,
 * }} input
 * @returns {MoneyResultKind}
 */
export function fiscalResultState(input) {
  const status = input.confidenceStatus || "";
  if (status === "MISSING_INFORMATION" || !input.hasInputs) {
    if (moneyKind(input.amount) === "missing") return "missing";
    if (!input.hasInputs) return "missing";
  }
  if (status === "ACCOUNTANT_REQUIRED" || status === "RULE_CONFLICT") return "impossible";
  if (status === "ESTIMATE") return "partial";
  if (moneyKind(input.amount) === "realZero" && (status === "CONFIRMED" || input.hasInputs)) return "realZero";
  if (moneyKind(input.amount) === "missing") return "missing";
  if (status === "CONFIRMED") return "calculated";
  if (input.hasInputs && moneyKind(input.amount) === "amount") return "partial";
  return "missing";
}

/**
 * Libellé FR pour un état résultat.
 * @param {MoneyResultKind} state
 */
export function fiscalResultLabel(state) {
  switch (state) {
    case "missing":
      return "Données manquantes";
    case "impossible":
      return "Calcul impossible pour l’instant";
    case "partial":
      return "Estimation partielle";
    case "calculated":
      return "Calculé";
    case "realZero":
      return "Zéro (calculé)";
    default:
      return "Données manquantes";
  }
}
