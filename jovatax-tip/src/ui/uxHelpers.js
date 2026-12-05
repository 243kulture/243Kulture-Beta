// @ts-check
/**
 * P1 UX — tâches unifiées, erreurs actionnables, états empty/loading.
 */

/**
 * @param {{ alertes?: any[], factures?: any[], depenses?: any[], advisorItems?: any[] }} input
 */
export function buildUnifiedTasks(input) {
  /** @type {{ id: string, title: string, detail?: string, severity: string, nav?: string, source: string }[]} */
  const tasks = [];

  for (const a of input.alertes || []) {
    tasks.push({
      id: `alert_${a.id}`,
      title: a.title,
      detail: a.message,
      severity: a.severity || "info",
      nav: a.kind === "document" ? "depenses" : a.kind === "cash" ? "factures" : a.kind === "deadline" ? "impots" : "accueil",
      source: "alert",
    });
  }

  for (const f of input.factures || []) {
    if (f.statut === "en retard") {
      tasks.push({
        id: `inv_late_${f.id}`,
        title: `Facture ${f.id} en retard`,
        detail: f.client || "",
        severity: "warning",
        nav: "factures",
        source: "invoice",
      });
    }
  }

  for (const d of input.depenses || []) {
    if (d.tva > 0 && d.hasInvoice === false) {
      tasks.push({
        id: `exp_doc_${d.id}`,
        title: "Justificatif manquant",
        detail: d.marchand || d.id,
        severity: "warning",
        nav: "depenses",
        source: "expense",
      });
    }
  }

  for (const item of input.advisorItems || []) {
    if (item.type === "missing" || item.action) {
      tasks.push({
        id: `adv_${item.id || item.title}`,
        title: item.title || item.label || "Action conseillée",
        detail: item.message || item.detail,
        severity: item.severity || "info",
        nav: item.module || "accueil",
        source: "advisor",
      });
    }
  }

  const order = { urgent: 0, warning: 1, info: 2 };
  return tasks
    .sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9))
    .slice(0, 8);
}

/**
 * Catalogue d'erreurs UI avec solution.
 * @param {string} code
 * @param {string} [fallback]
 */
export function explainError(code, fallback) {
  const map = {
    PLAN_REQUIRED: {
      title: "Fonction réservée à un plan supérieur",
      solution: "Ouvre Abonnement pour voir Standard / Standard Plus / Pro+.",
      cta: "plans",
    },
    NO_EMAIL_PROVIDER: {
      title: "Envoi e-mail non configuré",
      solution: "La relance n'a pas été envoyée (BLOCKED honnête). Branche un provider ou envoie manuellement.",
      cta: null,
    },
    NO_SUPABASE: {
      title: "Connexion cloud indisponible",
      solution: "Vérifie ta connexion ou réessaie. En mode local, les données restent sur cet appareil.",
      cta: "retry",
    },
    QUOTA_EXCEEDED: {
      title: "Quota d'échanges IA atteint",
      solution: "Attends la fenêtre de 5 h ou passe à un plan avec plus d'échanges.",
      cta: "plans",
    },
    RLS_DENIED: {
      title: "Accès refusé",
      solution: "Tu n'as pas le droit sur cette ressource (RLS). Si tu es comptable, vérifie que le client t'a autorisé.",
      cta: null,
    },
    NETWORK: {
      title: "Réseau indisponible",
      solution: "Réessaie dans un instant. Aucune action sensible n'a été simulée comme réussie.",
      cta: "retry",
    },
  };
  return (
    map[code] || {
      title: fallback || code || "Erreur",
      solution: "Réessaie ou contacte le support bêta si ça continue.",
      cta: "retry",
    }
  );
}

export const EMPTY_COPY = {
  factures: {
    title: "Aucune facture",
    body: "Crée ta première facture en 3 champs — HT, client, échéance.",
    cta: "Facturer",
  },
  depenses: {
    title: "Aucune dépense",
    body: "Photographie un ticket ou encode une dépense pour récupérer la TVA.",
    cta: "Photographier",
  },
  tasks: {
    title: "Rien à faire pour l'instant",
    body: "Les alertes, échéances et justificatifs manquants apparaîtront ici.",
    cta: null,
  },
  grants: {
    title: "Aucun comptable relié",
    body: "Invite ton cabinet avec un partage sélectif (Pro+). Rien n'est partagé sans ton accord explicite.",
    cta: "Inviter",
  },
};
