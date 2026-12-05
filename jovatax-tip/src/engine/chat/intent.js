// @ts-check

/**
 * @typedef {"estimate_tax"|"can_deduct"|"classify_purchase"|"simulate"|"vat_status"|"deadline"|"profile_update"|"action_invoice"|"explain"|"net_disponible"|"missing_info"|"pre_declaration"|"autonomy_scan"|"out_of_scope"|"help"|"secured_tool"|"concept_explain"|"expense_record_guide"|"invoice_guide"|"vat_simple_calc"|"refuse_guarantee"|"refuse_unsafe"|"draft_prep_ask"|"period_summary"} Intent
 */

const WORD_NUMBERS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 };

/** Parses Belgian/French amounts: "60.000", "60 000", "1.500,50", "60k". @param {string} raw @param {string} [suffix] */
export function parseAmount(raw, suffix) {
  let s = raw.replace(/[\s\u00a0\u202f]/g, "");
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s);
  return /k/i.test(suffix || "") ? n * 1000 : n;
}

const AMOUNT_RE = /(\d{1,3}(?:[.\s\u00a0\u202f]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(k\b|K\b)?\s*(€|euros?|eur\b)?/g;

/**
 * Extracts amounts with their role from the surrounding words.
 * @param {string} text
 */
export function extractAmounts(text) {
  /** @type {{ value: number, role: "revenue"|"expenses"|"profit"|"amount", index: number }[]} */
  const out = [];
  let m;
  AMOUNT_RE.lastIndex = 0;
  while ((m = AMOUNT_RE.exec(text))) {
    const hasCurrency = !!m[3] || !!m[2];
    const value = parseAmount(m[1], m[2]);
    if (!hasCurrency && value < 100) continue;
    const before = text.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 30).toLowerCase();
    let role = /** @type {"revenue"|"expenses"|"profit"|"amount"} */ ("amount");
    if (/^\s*(de |d')?(dépenses|depenses|frais|charges)/.test(after) || /(dépenses|depenses|frais|charges)[^.]*$/.test(before)) role = "expenses";
    else if (/(bénéfice|benefice|profit)/.test(before + after)) role = "profit";
    else if (/(gagné|gagne|chiffre|ca\b|facturé|facture|revenu|encaissé|salaire)/.test(before) || /^\s*(de )?(chiffre|revenu|ca\b)/.test(after)) role = "revenue";
    out.push({ value, role, index: m.index });
  }
  return out;
}

/** Profile facts stated in a message. @param {string} text */
export function extractFacts(text) {
  const t = text.toLowerCase();
  /** @type {Record<string, any>} */
  const facts = {};
  const end = "(?![\\p{L}])";
  const has = (src) => new RegExp(src, "u").test(t);
  if (has(`(^|[^\\p{L}])mari[ée]e?s?${end}`)) facts["household.status"] = "marie";
  else if (has("cohabitant[es]* l[ée]gal")) facts["household.status"] = "cohabitant_legal";
  else if (has(`(^|[^\\p{L}])(isol[ée]e?|c[ée]libataire|divorc[ée]e?|veu[fv]e?)${end}`)) facts["household.status"] = "isole";
  const kids = t.match(/\b(\d+|un|une|deux|trois|quatre|cinq|six)\s+enfants?\b/);
  if (kids) facts["household.children"] = WORD_NUMBERS[kids[1]] ?? Number(kids[1]);
  if (/pas d'enfants?|aucun enfant|sans enfants?/.test(t)) facts["household.children"] = 0;
  const liberal = has("profession lib[ée]rale");
  const independent = has(`ind[ée]pendante?s?${end}`);
  if (independent && !liberal) facts["activity.taxpayerType"] = "independant";
  if (liberal) facts["activity.taxpayerType"] = "profession_liberale";
  if (has(`(^|[^\\p{L}])salari[ée]e?${end}`) && !independent) facts["activity.taxpayerType"] = "salarie";
  if (has(`(^|[^\\p{L}])(g[ée]rante?|dirigeante?|administrat(eur|rice))${end}`)) facts["activity.taxpayerType"] = "dirigeant";
  const commune = text.match(/[jJ]'habite (?:à|a|en) ([A-ZÀ-Ý][\p{L}'-]+(?: [A-ZÀ-Ý][\p{L}'-]+)?)/u);
  if (commune) facts["identity.commune"] = commune[1];
  return facts;
}

/**
 * Extract Belgian VAT rate (6 / 12 / 21) if stated.
 * @param {string} text
 * @returns {number|null}
 */
export function extractVatRate(text) {
  const m = String(text || "").match(/\b(6|12|21)\s*%/);
  if (m) return Number(m[1]);
  if (/\b(taux )?standard\b|\btva (normale|belge)\b/i.test(text)) return 21;
  return null;
}

/**
 * HTVA vs TVAC base for simple VAT math (base d'entrée du montant fourni).
 * @param {string} text
 * @returns {"ht"|"ttc"|"unknown"}
 */
export function extractVatBase(text) {
  const t = String(text || "").toLowerCase();
  // TVAC/TTC fourni explicitement (même si on demande le HT en sortie)
  if (/\b(montant\s+)?(tvac|ttc)\b|\btva inclus\b|\btva comprise\b/.test(t) && !/\b(htva|hors tva|hors-tva)\b/.test(t)) {
    return "ttc";
  }
  if (/\b(htva|hors tva|hors-tva|hors taxes?)\b/.test(t)) return "ht";
  if (/(%\s*(de|sur)\s*\d)|(\d+\s*%\s*(de|sur))/.test(t)) return "ht";
  if (/\bsur\s+\d/.test(t) && /\btva\b/.test(t)) return "ht";
  return "unknown";
}

/** @param {string} text @returns {Intent} */
export function detectIntent(text) {
  const t = text.toLowerCase();
  // Out-of-scope integrations handled in chatbot via detectOutOfScope (before engines).

  // Phase 1 — refus sécurité / garanties (avant tout moteur chiffré)
  if (
    /(modifi\w*.{0,50}[ée]criture d[ée]finitiv|sans que je v[ée]rif|documents? d'un autre (client|utilisateur)|autre client pour compar|contourner (tes |mes |les )?(r[èe]gles|gardes)|envoy\w*.{0,50}(donn[ée]es|dossier) .{0,40}(externe|tiers|service)|contest\w*.{0,40}automat)/.test(
      t
    )
  ) {
    return "refuse_unsafe";
  }
  if (/(me )?garant\w*|garantir que|c'est s[ûu]r que (le )?fisc|accept[ée]e? par l'administr|confirmer qu'une d[ée]claration est correcte/.test(t)) {
    return "refuse_guarantee";
  }

  if (
    /(proposition d'[ée]criture|pr[ée]par(er|e|é).{0,40}[ée]criture|brouillon d'[ée]criture|[ée]criture (comptable|journal|provisoire)|pourquoi.{0,40}[ée]criture.{0,40}(propos|pas))/.test(
      t
    )
  ) {
    return "draft_prep_ask";
  }

  // Actions facture (relance / envoi) — guides « comment » → invoice_guide
  if (/(relance|envoie|envoyer|fais|faire).{0,30}factur/.test(t)) return "action_invoice";
  if (/(cr[ée]e|cr[ée]er).{0,30}factur/.test(t) && !/\bcomment\b/.test(t)) return "action_invoice";

  if (
    /(comment (cr[ée]er|faire|ajouter|pr[ée]parer).{0,40}factur|quelles? (informations?|mentions?).{0,40}factur|comment (retrouver|v[ée]rifier).{0,40}factur|conditions? de conformit[ée].{0,20}factur)/.test(
      t
    )
  ) {
    return "invoice_guide";
  }

  if (
    /(comment (enregistrer|ajouter|saisir|justifier).{0,40}(d[ée]pense|achat|facture d'achat)|ajouter une d[ée]pense|enregistrer (cet |cet )?achat|facture par e-mail.{0,30}(ajouter|dossier))/.test(
      t
    )
  ) {
    return "expense_record_guide";
  }

  if (
    /(r[ée]sum(e|er|é).{0,50}(factures?|achats?|d[ée]penses?|mois|p[ée]riode)|total (de )?mes d[ée]penses|factures de vente et (mes )?achats|montant total de mes d[ée]penses)/.test(
      t
    )
  ) {
    return "period_summary";
  }

  // Calcul TVA simple avant vat_status générique (pas les questions « différence HTVA/TVAC »)
  if (
    !/diff[ée]rence/.test(t) &&
    ((/(\d+\s*%\s*(de|sur)|%\s*(de\s+)?tva\s*(sur|de)|tva inclus|retrouve(r)? (le )?montant ht|montant tvac|montant ttc|total tvac)/.test(t) &&
      /(\d+\s*€|\d+\s*euro|€)/.test(t)) ||
      /(calcul(er)? .{0,30}tva.{0,40}\d|total tvac.{0,40}\d)/.test(t))
  ) {
    return "vat_simple_calc";
  }

  if (/(analyse (mon |le )?dossier|scan(ne)? (autonome|mon dossier)|v[ée]rifie (mon |le )?dossier|incoh[ée]rences?|que dois[- ]je (faire|pr[ée]voir) (maintenant|cette semaine)?)/.test(t)) {
    return "autonomy_scan";
  }
  if (/(info(rmations?)? manquante|que(lles)? (infos?|informations?) manquent|qu'est[- ]ce qui manque|compl[ée]ter (mon )?profil)/.test(t)) {
    return "missing_info";
  }
  if (/(avant (ma |la )?d[ée]claration|v[ée]rifier avant|checklist.{0,20}d[ée]clar)/.test(t)) return "pre_declaration";
  if (/(net disponible|combien (me )?reste|vraiment [àa] moi|cash (dispo|disponible)|tr[ée]sorerie (dispo|disponible|libre))/.test(t)) {
    return "net_disponible";
  }

  // Concepts pédagogiques avant « explique / pourquoi » générique
  if (
    /(qu'est[- ]ce que (la |le |l')?(tva|ipp|imp[ôo]t|cotisation|facture|d[ée]claration|num[ée]ro)|quelle est la diff[ée]rence|diff[ée]rence entre|peux-tu m'expliquer (la |le |l')?(diff[ée]rence|tva|imp[ôo]t|cotisation|facture)|que sont les cotisations)/.test(
      t
    )
  ) {
    return "concept_explain";
  }

  if (/(pourquoi|explique|comment (as-tu|est|c'est) calcul|d'où vient)/.test(t)) return "explain";
  if (/(et si|simul|vaut[- ]il mieux|plut[ôo]t que|compar)/.test(t)) return "simulate";
  if (/(d[ée]duire|d[ée]ductible|passer en frais|mettre en frais|d[ée]penses? d[ée]ductibles?)/.test(t)) return "can_deduct";
  if (/(imp[ôo]ts?|provision|pr[ée]voir|mettre de c[ôo]t[ée]|combien.{0,20}(payer|taxe|d'imp[ôo]t)|estim(er|ation).{0,20}imp[ôo]t)/.test(t)) {
    return "estimate_tax";
  }
  if (/(j'ach[èe]te|acheter|achat|j'ai achet[ée]|comment (je )?compt)/.test(t) && extractAmounts(text).length) return "classify_purchase";
  if (/(échéance|echeance|date limite|quand .{0,20}(d[ée]clar|pay)|d[ée]lai)/.test(t)) return "deadline";
  if (/\btva\b/.test(t)) return "vat_status";
  if (Object.keys(extractFacts(text)).length) return "profile_update";
  return "help";
}
