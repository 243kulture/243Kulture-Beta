import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Home,
  FileText,
  Receipt,
  Landmark,
  Camera,
  Plus,
  Send,
  Check,
  Clock,
  AlertTriangle,
  Upload,
  ChevronRight,
  X,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Video,
  Calendar,
  Sparkles,
  Building2,
  MessageCircle,
  ShieldCheck,
  Download,
  MoreHorizontal,
  Eye,
  EyeOff,
} from "lucide-react";
import { computeDashboard, analyzeInvoice } from "./engine/taxEngine.js";
import { computeNetDisponible } from "./engine/netDisponible.js";
import { buildJovataxAlerts, dedupeAdvisorWithAlerts } from "./engine/jovataxAlert.js";
import { buildTaxProfileState, normalizeOnboardingTax } from "./engine/multiProfile/taxProfileState.js";
import {
  nextProgressiveStep,
  prevProgressiveStep,
  deriveLegacyOnboarding,
  resumeProgressiveEtape,
  workspaceEtapeFromOnboarding,
} from "./ui/onboarding/progressiveFlow.js";
import {
  ChoixIndep,
  ChoixRegime,
  ChoixStructure,
  ChoixEntityIdentity,
  ChoixProSituation,
  ChoixCumuls,
} from "./ui/onboarding/ProgressiveOnboarding.jsx";
import { FiscalSituationBanner } from "./ui/FiscalSituationBanner.jsx";
import { CheckFlagsPanel } from "./ui/CheckFlagsPanel.jsx";
import { SimulationV1Sheet } from "./ui/SimulationV1Sheet.jsx";
import { SimplifieFiscalHub } from "./ui/SimplifieFiscalHub.jsx";
import { ParticulierHome } from "./ui/ParticulierHome.jsx";
import { DocumentsChecklist } from "./ui/DocumentsChecklist.jsx";
import { buildParticulierHomeModel } from "./ui/particulierJourney.js";
import {
  buildIndepNavItems,
  clampNavKey,
  resolveIndepNav,
  resolveSimplifieSections,
  splitIndepMobileNav,
  workspaceSituationLabel,
} from "./ui/workspaceNav.js";
import { eur0Safe, eurSafe, formatMoney } from "./ui/moneyDisplay.js";
import { RealEstatePanel } from "./ui/RealEstatePanel.jsx";
import { biensFromPreferences, summarizeRealEstate } from "./data/realEstate.js";
import { expenseVat } from "./engine/engines/vatEngine.js";
import { checkExpenseFull, checkInvoice } from "./engine/jovataxCheck.js";
import { preparePeppolOutbound, transmitPeppolInvoice } from "./peppol/peppolService.js";
import { normalizePeppolSeller, sellerPeppolReadiness } from "./peppol/seller.js";
import { isPeppolEdgeEnabled } from "./peppol/config.js";
import { PEPPOL_BETA_STATUS, PEPPOL_EMISSION_UNAVAILABLE, peppolInvoiceBadgeLabel } from "./peppol/statusLabels.js";
import { advise } from "./engine/advisorEngine.js";
import { profileFromOnboarding, setField, missingFor } from "./engine/profile.js";
import { canUse, isPremiumTier } from "./engine/premium.js";
import { respond, confirmAction, cancelAction, createChatState, suggestionsForState } from "./engine/chat/chatbot.js";
import { PLAN_CATALOG, normalizePlan, planAtLeast } from "./billing/planCatalog.js";
import { consumeAiExchange, fetchAiQuotaStatus, computeQuotaStatus } from "./billing/aiQuota.js";
import { personalizationForPlan } from "./billing/personalization.js";
import { localReminderMark } from "./billing/paymentReminders.js";
import {
  createQuoteDraft,
  convertQuoteToInvoice,
  isQuote,
  isAcceptedQuote,
  isRevenueInvoice,
  onlyRevenueInvoices,
} from "./billing/quoteToInvoice.js";
import { acceptQuoteWithSignature, getLockedQuotePdf } from "./billing/quoteAcceptance.js";
import { QuoteSignaturePad } from "./billing/QuoteSignaturePad.jsx";
import {
  gateQuoteAction,
  quoteAcceptMode,
  canViewQuoteHashTrail,
  canConvertQuoteToInvoice,
} from "./billing/quoteSignatureAccess.js";
import { resolveCabinetRoles } from "./comptable/roles.js";
import {
  showLegalValidationChrome,
  showInternalAuthHints,
  testerFacingBlockedCopy,
  testerFacingLegalStatus,
  testerFacingAuthError,
} from "./legal/legalDevChrome.js";
import { ProPlusTools } from "./ui/ProPlusTools.jsx";
import { WELCOME_BETA } from "./engine/chat/composer.js";
import { ACTION_PHASE_LABELS } from "./engine/chat/actionPhases.js";
import {
  emptyMemory,
  mergeConfirmedFacts,
  memoryReconnectSummary,
  recordDecision,
  applyChatTurnToMemory,
  mergeWorkState,
} from "./engine/chat/assistantMemory.js";
import { STATUS_MESSAGES } from "./engine/core/confidence.js";
import { BetaModeBar } from "./ui/BetaModeBar.jsx";
import { TesterFeedbackSheet } from "./ui/TesterFeedbackSheet.jsx";
import { useAuth } from "./auth/AuthProvider.jsx";
import { loadRememberedLogin, saveRememberedLogin } from "./auth/rememberedLogin.js";
import {
  loadWorkspace,
  upsertProfile,
  syncInvoices,
  syncExpenses,
  syncDocuments,
  fiscalProfileFromStorage,
  archiveInvoice,
} from "./data/workspace.js";
import { reportEntityPhase } from "./lib/syncStatus.js";
import { useWorkspaceRealtime } from "./hooks/useWorkspaceRealtime.js";
import { SyncIndicator } from "./ui/SyncIndicator.jsx";
import { UpdateGate } from "./ui/UpdateGate.jsx";
import { WhatsNewModal } from "./ui/WhatsNewModal.jsx";
import { patchWhatsNewPrefs } from "./lib/whatsNew.js";
import {
  loadAssistantMemory,
  saveAssistantMemory,
  loadOrCreateThread,
  appendAssistantMessage,
  fetchEffectivePlanServer,
} from "./data/assistantStore.js";
import {
  recordSignupConsents,
  recordBetaNdaConsent,
  CGU_VERSION,
  PRIVACY_DOC_VERSION,
  CGU_EFFECTIVE_DATE,
  CGU_STATUS,
  BETA_NDA_VERSION,
} from "./legal/consents.js";
import { ParametresConfidentialite } from "./legal/ParametresConfidentialite.jsx";
import { CompanySettings } from "./ui/CompanySettings.jsx";
import {
  resolveSellerOverlay,
  seedIdentityFromEntity,
  shouldShowCompanySettings,
} from "./ui/companySettings.js";
import { LegalReacceptGate } from "./legal/LegalReacceptGate.jsx";
import { BetaInviteGate } from "./legal/BetaInviteGate.jsx";
import { fetchBetaMember, isBetaInviteRequired, redeemBetaInvitation } from "./legal/betaInvite.js";
import { startPremiumCheckout, fetchLatestBillingState } from "./billing/mollieClient.js";
import {
  readBillingChoice,
  buildBillingChoice,
  reconcileChoiceWithActive,
  highlightPlanId,
  billingStatusCopy,
  canPersistPlanChoice,
} from "./billing/planChoice.js";
import { PortailComptable, userHasComptablePortal } from "./comptable/PortailComptable.jsx";
import { EspaceComptableClient } from "./comptable/EspaceComptableClient.jsx";
import { AutomationPanel } from "./ui/AutomationPanel.jsx";
import { buildUnifiedTasks } from "./ui/uxHelpers.js";
import { applyOverdueFromDates } from "./automation/overdue.js";
import { useDebouncedEffect } from "./hooks/useDebouncedCallback.js";
import { effectivePlanWithServer, canActivatePaidPlan, isMollieConfigured, assistantAiProviderStatus, isPremiumLike } from "./billing/planAccess.js";
import { tagDemoDataset } from "./data/demoDataset.js";
import { markCollectionDirty, clearConfirmedDirtyIds } from "./data/dirtyIds.js";
import {
  buildBiensClientsPrefsPatch,
  buildPendingAppointmentPrefsPatch,
} from "./data/prefsPatch.js";
import { demoLoadSyncOpts, demoClearSyncOpts, confirmDemoClear } from "./data/demoSyncPolicy.js";
import { uploadExpenseJustificatif, uploadDocumentOriginal } from "./data/storage.js";
import {
  analyzeDocumentFile,
  buildConfirmedExpense,
  DOCUMENT_SOURCE,
  findExpenseDuplicate,
} from "./ocr/index.js";
import {
  runExpenseDraft,
  assertDraftUiBound,
  markDraftAccepted,
  isDraftException,
} from "./engine/engines/runExpenseDraft.js";
import { DraftProposalPanel, DepensesExceptionsQueue } from "./ui/DraftProposalPanel.jsx";
import {
  capturePhotoNative,
  describeCaptureError,
  fileFromInputEvent,
  triggerFileInput,
  FILE_INPUT_SAFE_STYLE,
} from "./lib/documentCapture.js";
import { buildDocumentOnlyRecord, mergeChecklistWithPersisted } from "./lib/documentOnly.js";
import {
  DEFAULT_APP_THEME,
  applyDocumentTheme,
  loadAppTheme,
  paletteFor,
  saveAppTheme,
  themeLabel,
} from "./ui/appTheme.js";
import { ThemePicker } from "./ui/ThemePicker.jsx";

/* ------------------------------------------------------------------ *
 *  jovatax — prototype
 *  Une app de compta pour indépendants belges.
 *  Thèse : on ne montre jamais un plan comptable. On montre une seule
 *  chose — combien de cet argent est vraiment à toi.
 * ------------------------------------------------------------------ */

/** Palette live — sync via syncAppColors(themeId). Défaut = green brand. */
const C = { ...paletteFor(DEFAULT_APP_THEME).colors };

/** @param {"green"|"white"} themeId */
function syncAppColors(themeId) {
  Object.assign(C, paletteFor(themeId).colors);
}

/** Couleurs de statut uniformes (CONFIRMED / ESTIMATE / MISSING / overdue / action). */
const STATUS_VISUAL = {
  CONFIRMED: { fond: C.mineSoft, texte: C.mine, label: "Calcul confirmé", className: "nt-status--confirmed" },
  ESTIMATE: { fond: C.estimateSoft, texte: C.l1, label: "Estimation", className: "nt-status--estimate" },
  MISSING_INFORMATION: { fond: C.missingSoft, texte: C.missingFg, label: "Info manquante", className: "nt-status--missing" },
  ACCOUNTANT_REQUIRED: { fond: C.alertSoft, texte: C.alert, label: "À faire vérifier", className: "nt-status--action" },
  RULE_CONFLICT: { fond: C.alertSoft, texte: C.alert, label: "À faire vérifier", className: "nt-status--action" },
  overdue: { fond: C.alertSoft, texte: C.alert, label: "En retard", className: "nt-status--overdue" },
  action_required: { fond: C.alertSoft, texte: C.alert, label: "Action requise", className: "nt-status--action" },
};

const eur = (n) =>
  new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(n || 0);

const eur0 = (n) =>
  new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n || 0);

/* Parcours particulier : préférer eurSafe / eur0Safe (moneyDisplay) — missing ≠ 0 € */

const jour = (iso) =>
  new Date(iso).toLocaleDateString("fr-BE", { day: "2-digit", month: "short" });

const jourLong = (iso) =>
  new Date(iso).toLocaleDateString("fr-BE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const joursRestants = (iso) =>
  Math.max(0, Math.ceil((new Date(iso) - new Date()) / 86400000));

// Calcule le prochain identifiant à partir du plus grand suffixe numérique
// déjà utilisé, plutôt que de la longueur du tableau — évite les collisions
// quand plusieurs sources (scan, saisie manuelle…) créent des entrées.
const prochainId = (items, prefixe) => {
  const max = items.reduce((m, it) => {
    const n = parseInt(String(it.id).split("-").pop(), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${prefixe}-${max + 1}`;
};

// Génère des créneaux de rendez-vous sur les prochains jours ouvrés (lun-ven),
// à partir de demain, 4 horaires par jour.
const genererCreneaux = () => {
  const creneaux = [];
  const HEURES = ["09:00", "11:00", "14:00", "16:00"];
  let d = new Date();
  let joursOuvres = 0;
  while (joursOuvres < 6) {
    d = new Date(d.getTime() + 86400000);
    const jourSemaine = d.getDay();
    if (jourSemaine === 0 || jourSemaine === 6) continue;
    joursOuvres++;
    const iso = d.toISOString().slice(0, 10);
    HEURES.forEach((h) => creneaux.push({ id: `${iso}-${h}`, date: iso, heure: h }));
  }
  return creneaux;
};

/* ---------------------------- données ----------------------------- */

const FACTURES_INIT = [
  { id: "F-014", client: "Vanderlinden Coiffure", date: "2026-06-12", echeance: "2026-07-12", ht: 1250, statut: "payée", peppol: true, numeroEntreprise: "BE0456.789.123" },
  { id: "F-015", client: "Studio Marlow", date: "2026-07-02", echeance: "2026-08-01", ht: 2400, statut: "payée", peppol: true, numeroEntreprise: "BE0678.234.901" },
  { id: "F-016", client: "Brasserie De Kroon", date: "2026-07-18", echeance: "2026-08-01", ht: 890, statut: "en retard", peppol: true, numeroEntreprise: "BE0789.345.612" },
  { id: "F-017", client: "Nova Interim", date: "2026-08-03", echeance: "2026-09-02", ht: 1750, statut: "en attente", peppol: true, numeroEntreprise: "BE0890.456.723" },
];

const DEPENSES_INIT = [
  { id: "D-31", marchand: "Coolblue", note: "Dock USB-C", date: "2026-07-22", ttc: 149.0, tva: 25.86, deduct: 1 },
  { id: "D-30", marchand: "Le Pain Quotidien", note: "Repas client", date: "2026-07-19", ttc: 32.5, tva: 2.76, deduct: 0.69 },
  { id: "D-29", marchand: "Proximus", note: "Abonnement pro", date: "2026-07-08", ttc: 45.0, tva: 7.81, deduct: 1 },
  { id: "D-28", marchand: "TotalEnergies", note: "Carburant", date: "2026-07-04", ttc: 78.4, tva: 13.61, deduct: 0.75 },
  { id: "D-27", marchand: "Amazon", note: "Matériel de bureau", date: "2026-07-01", ttc: 63.2, tva: 10.97, deduct: 1 },
];

const DOCS_INIT = [
  { id: "X-1", nom: "Attestation cotisations sociales", annee: "2025", source: "Caisse sociale", date: "2026-03-14" },
  { id: "X-2", nom: "Fiche 281.50", annee: "2025", source: "Comptable", date: "2026-02-28" },
  { id: "X-3", nom: "Déclaration TVA T2", annee: "2026", source: "jovatax", date: "2026-07-18" },
  { id: "X-4", nom: "Avertissement-extrait de rôle", annee: "2024", source: "SPF Finances", date: "2025-11-09" },
];

// Numéro d'entreprise belge : BE + 10 chiffres (format BE0123.456.789, points optionnels).
const numeroEntrepriseValide = (v) => /^BE0\d{3}\.?\d{3}\.?\d{3}$/.test((v || "").trim().toUpperCase());


const CASH_DEPART = 4200;


/* -------------------- profils simplifiés (non-indépendants) -------------------- */

const DOCS_COMMUNS = [
  {
    id: "commun-1",
    nom: "Avertissement-extrait de rôle",
    aide: "Ton dernier calcul d'impôt (année précédente), pour comparer.",
    obligatoire: true,
    statutInit: "à fournir",
  },
  {
    id: "commun-2",
    nom: "Composition de ménage",
    aide: "Seulement si ta situation familiale a changé — mariage, naissance, déménagement.",
    obligatoire: false,
    statutInit: "à fournir",
  },
  {
    id: "commun-3",
    nom: "Épargne-pension ou assurance-vie",
    aide: "L'attestation annuelle de ta banque ou assurance, si tu épargnes pour ta pension.",
    obligatoire: false,
    statutInit: "à fournir",
  },
];

const PROFILS_SIMPLIFIES = {
  ouvrier: {
    label: "Salarié",
    sousTitre: "Salaire classique, avec ou sans avantages ou enfants à charge",
    docs: [
      {
        id: "ouv-1",
        nom: "Fiche fiscale 281.10",
        aide: "Ton employeur te l'envoie en général en février. Elle reprend tout ton salaire de l'année.",
        obligatoire: true,
        statutInit: "à fournir",
      },
      {
        id: "ouv-enfant",
        nom: "Attestation frais de garde / enfant à charge",
        aide: "Si tu as un enfant à charge : crèche, garderie, ou justificatif pour la réduction d'impôt.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
      {
        id: "ouv-2",
        nom: "Attestation frais de déplacement",
        aide: "Si tu vas au travail en transports en commun, à vélo, ou en covoiturage organisé.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
      {
        id: "ouv-3",
        nom: "Avantages en nature",
        aide: "Voiture de société, GSM ou ordinateur fournis par l'employeur — seulement si tu en as.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
    ],
  },
  chomeur: {
    label: "Demandeur d'emploi",
    sousTitre: "Allocations ONEM — précise ensuite un éventuel revenu complémentaire",
    docs: [
      {
        id: "cho-1",
        nom: "Fiche fiscale 281.13",
        aide: "Envoyée par l'ONEM ou ton organisme de paiement. Elle reprend tes allocations de l'année.",
        obligatoire: true,
        statutInit: "à fournir",
      },
      {
        id: "cho-2",
        nom: "Fiche fiscale du revenu complémentaire",
        aide: "Seulement si tu as un revenu à côté : 281.10 (salarié) ou 281.50 (indépendant complémentaire).",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
      {
        id: "cho-3",
        nom: "Formulaire C4",
        aide: "Seulement si tu es sorti du chômage à un moment cette année.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
    ],
  },
  pensionne: {
    label: "Pensionné",
    sousTitre: "Pension légale ou complémentaire — couverture fiscale encore partielle",
    docs: [
      {
        id: "pen-1",
        nom: "Fiche fiscale pension (281.11 / organisme)",
        aide: "Relevé annuel de ta pension légale ou complémentaire.",
        obligatoire: true,
        statutInit: "à fournir",
      },
      {
        id: "pen-2",
        nom: "Attestation épargne-pension",
        aide: "Si tu continues une épargne-pension ou assurance-vie déductible.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
    ],
  },
  particulier: {
    label: "Particulier sans revenus pro",
    sousTitre: "Pas de salaire ni d'activité — mobiliers, donations, situation personnelle",
    docs: [],
  },
  asbl: {
    label: "Travailleur ASBL",
    sousTitre: "Salarié ou bénévole dans une association",
    docs: [
      {
        id: "asbl-1",
        nom: "Fiche fiscale 281.10",
        aide: "Ton association te l'envoie si tu es salarié chez elle.",
        obligatoire: true,
        statutInit: "à fournir",
      },
      {
        id: "asbl-2",
        nom: "Attestation de volontariat",
        aide: "Si tu reçois des défraiements comme bénévole — souvent non imposables sous un certain plafond.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
      {
        id: "asbl-3",
        nom: "Frais réels justifiés",
        aide: "Seulement si tu as choisi de déduire tes frais réels plutôt que le forfait.",
        obligatoire: false,
        conditional: true,
        statutInit: "à fournir",
      },
    ],
  },
};

/* -------------------------- profil bailleur -------------------------- */

const DOCS_BAILLEUR = [
  {
    id: "bail-1",
    nom: "Avertissement-extrait de rôle",
    aide: "Ton dernier calcul d'impôt (année précédente), pour comparer.",
    obligatoire: true,
    statutInit: "à fournir",
  },
  {
    id: "bail-2",
    nom: "Attestations d'intérêts hypothécaires",
    aide: "Une par crédit en cours — ta banque te les envoie chaque année en février.",
    obligatoire: true,
    statutInit: "à fournir",
  },
  {
    id: "bail-3",
    nom: "Avis de précompte immobilier",
    aide: "Un par bien — vérifie qu'ils sont tous payés à temps.",
    obligatoire: true,
    statutInit: "à fournir",
  },
  {
    id: "bail-4",
    nom: "Contrats de bail signés",
    aide: "Pour chaque bien loué de manière classique (hors Airbnb/Booking).",
    obligatoire: false,
    statutInit: "à fournir",
  },
  {
    id: "bail-5",
    nom: "Décomptes de charges copropriété",
    aide: "Si un ou plusieurs biens sont en copropriété.",
    obligatoire: false,
    statutInit: "à fournir",
  },
  {
    id: "bail-6",
    nom: "Relevés annuels Airbnb / Booking",
    aide: "Le récapitulatif des revenus versé par la plateforme, pour les biens en location courte durée.",
    obligatoire: false,
    statutInit: "à fournir",
  },
];

/* --------------------------- composants --------------------------- */

function Pastille({ statut }) {
  const map = {
    payée: { ...STATUS_VISUAL.CONFIRMED, label: "Payée" },
    "en attente": { ...STATUS_VISUAL.ESTIMATE, label: "En attente" },
    "en retard": { ...STATUS_VISUAL.overdue, label: "En retard" },
    relancée: { fond: C.warnSoft, texte: C.warnFg, label: "Relancée (local)", className: "nt-status--warn" },
    relance_bloquee: { ...STATUS_VISUAL.action_required, label: "Relance BLOCKED" },
    devis: { ...STATUS_VISUAL.ESTIMATE, label: "Devis" },
    accepte: { ...STATUS_VISUAL.CONFIRMED, label: "Devis accepté" },
    accepted: { ...STATUS_VISUAL.CONFIRMED, label: "Devis accepté" },
    accepté: { ...STATUS_VISUAL.CONFIRMED, label: "Devis accepté" },
    converti: { ...STATUS_VISUAL.CONFIRMED, label: "Devis converti" },
    "à fournir": { ...STATUS_VISUAL.MISSING_INFORMATION, label: "À fournir" },
    ajouté: { fond: C.warnSoft, texte: C.warnFg, label: "Ajouté", className: "nt-status--warn" },
    "à vérifier": { ...STATUS_VISUAL.ESTIMATE, label: "À vérifier" },
    /** Legacy — traité comme Ajouté (jamais auto-validé) */
    envoyé: { fond: C.warnSoft, texte: C.warnFg, label: "Ajouté", className: "nt-status--warn" },
    validé: { ...STATUS_VISUAL.CONFIRMED, label: "Validé" },
  };
  const s = map[statut] || map["en attente"];
  return (
    <span className={`nt-status ${s.className || ""}`} style={{ background: s.fond, color: s.texte }}>
      {s.label}
    </span>
  );
}

/** Carte: chrome léger par défaut ; `plain` = air + typo sans bordure. */
function Carte({ children, className = "", plain = false, ...rest }) {
  return (
    <div
      className={`rounded-2xl ${className}`}
      style={{
        background: plain ? "transparent" : C.surface,
        border: plain ? "none" : `1px solid rgba(20,22,31,0.06)`,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

function Titre({ eyebrow, children }) {
  return (
    <div className="mb-6">
      {eyebrow && (
        <div className="nt-eyebrow mb-1.5" style={{ color: C.muted }}>
          {eyebrow}
        </div>
      )}
      <h1 className="nt-display text-[1.75rem] md:text-3xl leading-tight" style={{ color: C.ink }}>
        {children}
      </h1>
    </div>
  );
}

function Sheet({ open, onClose, titre, children }) {
  const panneauRef = React.useRef(null);
  const declencheurRef = React.useRef(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panneauRef.current) return;
      const focusables = panneauRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const premier = focusables[0];
      const dernier = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    };
    if (open) {
      declencheurRef.current = document.activeElement;
      window.addEventListener("keydown", onKey);
      const t = setTimeout(() => {
        const premier = panneauRef.current?.querySelector(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        (premier || panneauRef.current)?.focus();
      }, 30);
      return () => {
        window.removeEventListener("keydown", onKey);
        clearTimeout(t);
      };
    } else if (declencheurRef.current) {
      declencheurRef.current.focus?.();
      declencheurRef.current = null;
    }
    // IMPORTANT : ne dépend que de `open`. Si `onClose` (recréé à chaque render
    // du parent, ex. onClose={() => setSheet(false)}) était dans le tableau de
    // dépendances, cet effet se relançait à CHAQUE frappe au clavier — et son
    // setTimeout reprenait le focus 30ms plus tard, coupant la saisie après
    // un seul caractère. onCloseRef garde toujours la dernière version sans
    // provoquer ce ré-déclenchement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center">
      <div
        className="absolute inset-0"
        style={{ background: "rgba(20,22,31,.45)" }}
        onClick={onClose}
      />
      <div
        ref={panneauRef}
        tabIndex={-1}
        className="nt-sheet relative w-full md:max-w-lg overflow-y-auto rounded-t-3xl md:rounded-3xl"
        style={{ background: C.surface, maxHeight: "92vh" }}
        role="dialog"
        aria-modal="true"
        aria-label={titre}
      >
        <div
          className="sticky top-0 flex items-center justify-between px-5 py-4"
          style={{ background: C.surface, borderBottom: `1px solid ${C.line}` }}
        >
          <h2 className="nt-display text-lg" style={{ color: C.ink }}>
            {titre}
          </h2>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-full p-2"
            style={{ background: C.paper, color: C.ink }}
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

function Champ({ label, aide, children }) {
  return (
    <label className="block mb-4">
      <span className="block text-sm font-medium mb-1.5" style={{ color: C.ink }}>
        {label}
      </span>
      {children}
      {aide && (
        <span className="block text-xs mt-1.5" style={{ color: C.muted }}>
          {aide}
        </span>
      )}
    </label>
  );
}

const inputStyle = {
  background: C.paper,
  border: `1px solid ${C.line}`,
  color: C.ink,
};

/* --------------------------- zone premium --------------------------- */

const PERIODES_RESUME = {
  mois: { label: "Ce mois-ci", mois: 1 },
  trimestre: { label: "Ce trimestre", mois: 3 },
  semestre: { label: "Ce semestre", mois: 6 },
  annee: { label: "Cette année", mois: 12 },
};

function debutPeriode(cle, ref = new Date()) {
  const taille = PERIODES_RESUME[cle].mois;
  const m = Math.floor(ref.getMonth() / taille) * taille;
  return new Date(ref.getFullYear(), m, 1);
}

// Revenus HT facturés et dépenses HT (TTC − TVA) de la période civile en cours.
// Devis exclus du CA (Module A P0).
function resumePeriode(cle, factures = [], depenses = [], ref = new Date()) {
  const debut = debutPeriode(cle, ref);
  const dans = (d) => {
    const x = new Date(d);
    return x >= debut && x <= ref;
  };
  const facturesCa = onlyRevenueInvoices(factures);
  const revenus = facturesCa.filter((f) => dans(f.date)).reduce((s, f) => s + (Number(f.ht) || 0), 0);
  const charges = depenses.filter((d) => dans(d.date)).reduce((s, d) => s + (Number(d.ttc) || 0) - (Number(d.tva) || 0), 0);
  const nb = facturesCa.filter((f) => dans(f.date)).length + depenses.filter((d) => dans(d.date)).length;
  return { revenus, depenses: charges, net: revenus - charges, nb, debut };
}

const LOGICIELS_COMPTABLES = ["Winbooks", "Yuki", "Exact Online", "Adsolut", "Horus", "Silverfin"];

/* --------------------- abonnement global (4 offres) --------------------- */
/* Catalogue central : src/billing/planCatalog.js — enforcement serveur.   */

const PLANS = Object.fromEntries(
  Object.values(PLAN_CATALOG).map((p) => [
    p.id,
    {
      nom: p.nom,
      icone: p.id === "essentiel" ? "·" : p.id === "pro_plus" ? "◆" : p.id === "standard_plus" ? "★" : "○",
      prix: p.prix,
      tagline: p.tagline,
      avantages: p.avantages,
      facturesParSemaine: p.id === "essentiel" ? 10 : Infinity,
    },
  ])
);
/* Alias affichage legacy */
PLANS.premium = PLANS.standard_plus;

function PlanBadge({ plan, onClick, pendingLabel = null }) {
  const p = PLANS[plan] || PLANS.essentiel;
  return (
    <button
      onClick={onClick}
      className="rounded-full px-3 py-1.5 text-xs font-medium"
      style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
      title={pendingLabel || undefined}
    >
      {p.icone} {p.nom}
      {pendingLabel ? (
        <span className="ml-1 opacity-70" style={{ fontWeight: 500 }}>
          · choix
        </span>
      ) : null}
    </button>
  );
}

function LockedFeature({ title, description, required, onUpgrade }) {
  return (
    <Carte className="p-4">
      <div className="flex gap-3">
        <div className="rounded-xl p-2" style={{ background: C.paper }}>
          🔒
        </div>
        <div>
          <div className="font-medium" style={{ color: C.ink }}>
            {title}
          </div>
          <div className="text-xs mt-1" style={{ color: C.muted }}>
            {description}
          </div>
          <button
            onClick={onUpgrade}
            className="nt-action mt-3 rounded-xl px-3.5 py-2 text-sm font-medium"
            style={{ background: C.brand, color: C.onBrand }}
          >
            Passer à {required}
          </button>
        </div>
      </div>
    </Carte>
  );
}

function PlansSheet({
  plan,
  chosenPlan = null,
  statusDetail = null,
  statusNextStep = null,
  onChoose,
  onClose,
  persistence = false,
}) {
  const mollieReady = persistence && isMollieConfigured();
  const active = normalizePlan(plan);
  const chosen = normalizePlan(chosenPlan || plan);
  const highlighted = highlightPlanId({ activePlan: active, chosenPlan: chosen });
  const entries = ["essentiel", "standard", "standard_plus", "pro_69", "pro_plus", "entreprise"].map(
    (k) => [k, PLANS[k]]
  );
  return (
    <Sheet open={true} onClose={onClose} titre="Ton abonnement">
      {(statusDetail || statusNextStep) && (
        <div
          className="rounded-2xl px-4 py-3 mb-3 text-xs leading-relaxed"
          style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.l1 }}
          role="status"
        >
          {statusDetail && <p>{statusDetail}</p>}
          {statusNextStep && (
            <p className="mt-1 font-medium" style={{ color: C.ink }}>
              {statusNextStep}
            </p>
          )}
        </div>
      )}
      <div className="space-y-3">
        {entries.map(([k, p]) => {
          const isActive = active === k;
          const isChosen = chosen === k && chosen !== active;
          const isHighlight = highlighted === k;
          return (
            <button
              key={k}
              onClick={() => onChoose(k)}
              className="w-full text-left rounded-2xl p-5"
              style={{
                background: isHighlight ? C.brand : C.surface,
                color: isHighlight ? "#fff" : C.ink,
                border: `1px solid ${isHighlight ? C.brand : C.line}`,
              }}
            >
              <div className="flex items-baseline justify-between mb-2">
                <b>
                  {p.icone} jovatax {p.nom}
                </b>
                <div className="nt-display text-xl">
                  {p.prix === 0 ? (
                    "Gratuit"
                  ) : (
                    <>
                      {p.prix}&nbsp;€<span className="text-xs font-normal"> /mois</span>
                    </>
                  )}
                </div>
              </div>
              <div className="text-xs mb-3" style={{ opacity: 0.8 }}>
                {p.tagline}
              </div>
              <div className="space-y-1.5">
                {p.avantages.map((a) => (
                  <div key={a} className="flex items-start gap-2 text-xs">
                    <Check size={12} className="mt-0.5 shrink-0" />
                    <span>{a}</span>
                  </div>
                ))}
              </div>
              {isActive && (
                <div className="mt-3 text-xs font-medium" style={{ opacity: 0.85 }}>
                  Formule active (droits)
                </div>
              )}
              {isChosen && (
                <div className="mt-3 text-xs font-medium" style={{ opacity: 0.85 }}>
                  Choisi — pas encore activé
                </div>
              )}
              {!persistence && isHighlight && k !== "essentiel" && (
                <div className="mt-3 text-xs font-medium" style={{ opacity: 0.85 }}>
                  Aperçu local — pas un abonnement payé
                </div>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-xs mt-4 text-center leading-relaxed" style={{ color: C.muted }}>
        {persistence && !mollieReady
          ? showLegalValidationChrome()
            ? "Tu peux enregistrer un choix d'offre. Activation payante : Mollie À CONFIGURER — aucune activation simulée. HUMAN doit créer les prix 8,99 / 29 / 119 €."
            : "Tu peux enregistrer un choix d'offre. L'activation payante arrivera bientôt — aucun prélèvement n'est lancé ici."
          : mollieReady
            ? showLegalValidationChrome()
              ? `Informations précontractuelles : offres soumises aux CGU v${CGU_VERSION} (${CGU_STATUS}). Prix indicatifs — À VALIDER JURIDIQUEMENT. Redirection Mollie avec obligation de payer. Le choix est conservé ; les droits s'activent seulement après paiement confirmé.`
              : `Offres soumises aux CGU v${CGU_VERSION}. Paiement via Mollie — les droits s'activent après confirmation.`
            : "Paiement Mollie : à venir. Sans branchement, changer d'offre ici enregistre un choix local et ne déclenche aucun prélèvement réel."}
      </p>
      <p className="text-xs mt-2 text-center">
        <a href="/legal/conditions-generales-jovatax.md" target="_blank" rel="noreferrer" className="underline" style={{ color: C.l1 }}>
          Lire les CGU (plans & délégation — brouillon)
        </a>
      </p>
    </Sheet>
  );
}

function Banque({ plan, userId, factures, depenses, dashboardRun, onFacturesUpdate, onUpgrade }) {
  return (
    <div>
      <Titre eyebrow="Quotidien">Automatisation & banque</Titre>
      <Carte className="p-4 mb-4">
        <div className="font-medium text-sm" style={{ color: C.ink }}>
          Connexion bancaire (PSD2)
        </div>
        <p className="text-xs mt-1" style={{ color: C.muted }}>
          À VENIR / BLOCKED — aucune synchro réelle, aucun paiement « reçu » inventé. L&apos;automation ci-dessous
          s&apos;appuie uniquement sur tes factures Jovatax et les dates d&apos;échéance.
        </p>
        {onUpgrade && (
          <button type="button" disabled className="mt-2 text-xs rounded-full px-3 py-1.5" style={{ background: C.line, color: C.muted }}>
            Banque · à venir
          </button>
        )}
      </Carte>
      <AutomationPanel
        plan={plan}
        userId={userId}
        factures={factures}
        depenses={depenses}
        dashboardRun={dashboardRun}
        onFacturesUpdate={onFacturesUpdate}
      />
    </div>
  );
}

function EspaceComptable({ plan, userId, onUpgrade }) {
  return (
    <div>
      <Titre eyebrow="Collaboration">Comptable</Titre>
      <EspaceComptableClient plan={plan} userId={userId} onUpgrade={onUpgrade} />
    </div>
  );
}

function PremiumZone({
  plan,
  onOuvrirAbonnement,
  titreBouton = "Passer en Premium",
  sousTitre = "Discute directement avec ton comptable",
  conseils,
  factures = [],
  depenses = [],
}) {
  const [sheetOuvert, setSheetOuvert] = useState(false);
  const [vue, setVue] = useState("conseils");
  const [periode, setPeriode] = useState("mois");
  const [logicielChoisi, setLogicielChoisi] = useState(null);
  const [interesse, setInteresse] = useState(false);

  const estPremium = isPremiumLike(plan);
  const itemsConseils = conseils?.result.items.filter((i) => i.type !== "missing") || [];
  const resume = resumePeriode(periode, factures, depenses);

  const onglets = [
    ["conseils", "Conseils"],
    ["resumes", "Résumés"],
    ["messagerie", "Messagerie"],
    ["connexion", "Logiciel"],
  ];

  return (
    <>
      <button
        onClick={() => setSheetOuvert(true)}
        className="nt-action w-full rounded-2xl p-4 flex items-center gap-3 text-left mb-5"
        style={{ background: C.brand, color: C.onBrand }}
      >
        <div className="rounded-xl p-2 shrink-0" style={{ background: "rgba(255,255,255,.14)" }}>
          <Sparkles size={17} />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-medium">{estPremium ? "Espace Premium" : titreBouton}</div>
          <div className="text-xs truncate" style={{ opacity: 0.72 }}>
            {estPremium ? "Conseils et résumés" : sousTitre}
          </div>
        </div>
      </button>

      <Sheet open={sheetOuvert} onClose={() => setSheetOuvert(false)} titre={estPremium ? "Espace Premium" : "jovatax Premium"}>
        {!estPremium ? (
          <div>
            <Carte className="p-5 mb-5">
              <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                Premium — {PLANS.premium.prix}&nbsp;€/mois
              </div>
              <div className="space-y-1.5">
                {PLANS.premium.avantages.map((a) => (
                  <div key={a} className="flex items-start gap-2 text-xs" style={{ color: C.ink }}>
                    <Check size={12} className="mt-0.5 shrink-0" />
                    <span>{a}</span>
                  </div>
                ))}
              </div>
            </Carte>
            <button
              onClick={() => {
                setSheetOuvert(false);
                onOuvrirAbonnement?.();
              }}
              className="nt-action w-full rounded-2xl py-3.5 font-medium"
              style={{ background: C.brand, color: C.onBrand }}
            >
              Voir les offres
            </button>
            <div className="text-xs text-center mt-2" style={{ color: C.muted }}>
              Sans engagement, résiliable à tout moment.
            </div>
          </div>
        ) : (
          <div>
            <div className="flex gap-2 mb-4">
              {onglets.map(([cle, label]) => (
                <button
                  key={cle}
                  onClick={() => setVue(cle)}
                  aria-pressed={vue === cle}
                  className="flex-1 rounded-xl py-2 text-xs font-medium"
                  style={{ background: vue === cle ? C.brand : C.paper, color: vue === cle ? "#fff" : C.ink }}
                >
                  {label}
                </button>
              ))}
            </div>

            {vue === "messagerie" && (
              <Carte className="p-4">
                <div className="text-sm font-medium" style={{ color: C.ink }}>
                  Messagerie avec ton comptable · à venir
                </div>
                <div className="text-xs mt-1.5" style={{ color: C.muted }}>
                  Elle n'est pas encore reliée à un cabinet : aucun message ne peut être envoyé ni reçu pour l'instant.
                  En attendant, pose ta question à l'assistant ou envoie ton dossier à ton comptable depuis l'onglet Impôts.
                </div>
              </Carte>
            )}

            {vue === "conseils" && (
              <div className="space-y-3">
                {itemsConseils.length === 0 ? (
                  <Carte className="p-4">
                    <div className="text-sm" style={{ color: C.muted }}>
                      Pas encore de conseil pour ta situation. Ajoute tes factures et dépenses, et complète ton profil pour en recevoir.
                    </div>
                  </Carte>
                ) : (
                  itemsConseils.map((i) => (
                    <Carte key={i.id} className="p-4">
                      <div className="text-sm font-medium" style={{ color: i.type === "alert" ? C.alert : C.ink }}>
                        {i.title}
                      </div>
                      <div className="text-xs mt-1" style={{ color: C.l1 }}>
                        {i.message}
                      </div>
                    </Carte>
                  ))
                )}
              </div>
            )}

            {vue === "resumes" && (
              <div>
                <div className="flex gap-2 mb-4 flex-wrap">
                  {Object.entries(PERIODES_RESUME).map(([cle, r]) => (
                    <button
                      key={cle}
                      onClick={() => setPeriode(cle)}
                      aria-pressed={periode === cle}
                      className="rounded-full px-3 py-1.5 text-sm"
                      style={{
                        background: periode === cle ? C.brand : C.surface,
                        color: periode === cle ? "#fff" : C.ink,
                        border: `1px solid ${periode === cle ? C.brand : C.line}`,
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <Carte className="p-5">
                  <div className="flex justify-between text-sm mb-2">
                    <span style={{ color: C.muted }}>Revenus facturés (HT)</span>
                    <span className="nt-mono" style={{ color: C.ink }}>
                      {eur(resume.revenus)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm mb-2">
                    <span style={{ color: C.muted }}>Dépenses (hors TVA)</span>
                    <span className="nt-mono" style={{ color: C.ink }}>
                      {eur(resume.depenses)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm pt-2 mb-3" style={{ borderTop: `1px solid ${C.line}` }}>
                    <span style={{ color: C.ink }}>Net avant impôts et cotisations</span>
                    <span className="nt-mono font-medium" style={{ color: resume.net < 0 ? C.alert : C.mine }}>
                      {eur(resume.net)}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: C.muted }}>
                    {resume.nb === 0
                      ? "Aucune facture ni dépense sur cette période."
                      : `Depuis le ${jour(resume.debut.toISOString().slice(0, 10))} · ${resume.nb} pièce${resume.nb > 1 ? "s" : ""} encodée${resume.nb > 1 ? "s" : ""} dans jovatax.`}
                  </div>
                </Carte>
              </div>
            )}

            {vue === "connexion" && (
              <div>
                <p className="text-sm mb-1" style={{ color: C.ink }}>
                  Connexion au logiciel de ton comptable · à venir
                </p>
                <p className="text-xs mb-4" style={{ color: C.muted }}>
                  Aucune synchronisation n'est active pour l'instant. Indique le logiciel de ton comptable : on s'en servira pour prioriser les connexions.
                </p>
                <div className="flex flex-wrap gap-2 mb-5">
                  {LOGICIELS_COMPTABLES.map((l) => (
                    <button
                      key={l}
                      onClick={() => {
                        setLogicielChoisi(l);
                        setInteresse(false);
                      }}
                      aria-pressed={logicielChoisi === l}
                      className="rounded-full px-3 py-1.5 text-sm"
                      style={{
                        background: logicielChoisi === l ? C.brand : C.surface,
                        color: logicielChoisi === l ? "#fff" : C.ink,
                        border: `1px solid ${logicielChoisi === l ? C.brand : C.line}`,
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                {interesse ? (
                  <div className="text-sm flex items-center gap-2" style={{ color: C.mine }}>
                    <Check size={15} /> Noté : {logicielChoisi}. Rien n'est encore synchronisé.
                  </div>
                ) : (
                  <button
                    onClick={() => setInteresse(true)}
                    disabled={!logicielChoisi}
                    className="nt-action w-full rounded-2xl py-3.5 font-medium"
                    style={{
                      background: logicielChoisi ? C.brand : C.line,
                      color: logicielChoisi ? "#fff" : C.muted,
                    }}
                  >
                    C'est son logiciel
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}

/* ------------------------- écran : accueil ------------------------- */

function Accueil({
  chiffres,
  netBloc,
  alertes = [],
  factures = [],
  taches = [],
  confiance,
  onNav,
  onNouvelleFacture,
  onScan,
  prenom = "Toi",
  loading = false,
  homeCopy = null,
  showProCtas = true,
}) {
  const monte = true;
  const [couche, setCouche] = useState(null);
  const eyebrow = homeCopy?.homeEyebrow || "Tu peux te payer";
  const invoiceVerb = homeCopy?.invoiceVerb || "Facturer";
  const invoiceHint = homeCopy?.invoiceHint || "3 champs, c'est parti";
  const scanHint = homeCopy?.scanHint || "Ticket · TVA calculée";

  const { solde, aToi, tva, cotis, impots, facture, encaisse, attente } = chiffres;
  const netHidden = netBloc?.hidden;
  const net = netHidden ? aToi : netBloc?.netDisponible ?? aToi;

  const tq = trimestreEnCours();
  const vatDl = chiffres.analysis?.vatDeadline;
  const echeances = [
    ...(vatDl?.due && tva > 0 ? [{ cle: "tva", titre: `Déclaration TVA · ${vatDl.quarter}`, date: vatDl.due }] : []),
    { cle: "cotis", titre: `Cotisations sociales · ${tq.label}`, date: tq.date },
  ];

  const couches = [
    {
      cle: "toi",
      label: netHidden ? "Trésorerie indicative" : eyebrow,
      montant: net,
      couleur: C.mine,
      phrase:
        netBloc?.disclaimer ||
        (netHidden
          ? "Estimation salarié/particulier : le net disponible pro s’applique à l’activité indépendante."
          : "Ce que tu peux te payer sans mauvaise surprise. Tout le reste est déjà promis à quelqu'un d'autre."),
    },
    { cle: "impots", label: "Impôts", montant: impots, couleur: C.l3, phrase: "Provision pour ta déclaration. Estimation large : mieux vaut en avoir trop mis que pas assez." },
    { cle: "cotis", label: "Cotisations", montant: cotis, couleur: C.l2, phrase: `Ta caisse d'assurances sociales prélève chaque trimestre. Ce montant est à payer au plus tard le ${jourLong(tq.date)}.` },
    { cle: "tva", label: "TVA", montant: tva, couleur: C.l1, phrase: "La TVA que tes clients t'ont payée ne t'appartient pas : tu la reverses à chaque déclaration, moins celle de tes achats." },
  ];

  const prochaine = echeances.map((e) => ({ ...e, j: joursRestants(e.date) })).sort((a, b) => a.j - b.j)[0];
  const detail = couches.find((c) => c.cle === couche);
  const reference = Math.max(solde, couches.reduce((s, c) => s + c.montant, 0), 1);

  const enAttente = onlyRevenueInvoices(factures).filter(
    (f) => f.statut === "en attente" || f.statut === "relancée"
  );
  const cetteSemaine = enAttente.filter((f) => joursRestants(f.echeance) <= 7);
  const montantCetteSemaine = cetteSemaine.reduce((s, f) => s + f.ht * (1 + (f.tva ?? 21) / 100), 0);
  const montantEnAttenteTotal = enAttente.reduce((s, f) => s + f.ht * (1 + (f.tva ?? 21) / 100), 0);
  const tachesVisibles = taches.slice(0, 3);
  const alertesVisibles = alertes.slice(0, 3);

  return (
    <div className="nt-enter">
      <div className="mb-2 text-sm" style={{ color: C.muted }}>
        Salut {prenom} · trimestre en cours
      </div>

      {/* Insight principal — pas une carte */}
      <section className="nt-enter nt-enter-delay-1 mb-6" aria-labelledby="jt-insight-title">
        <div className="nt-eyebrow mb-2" style={{ color: C.mine }} id="jt-insight-title">
          {eyebrow}
        </div>
        <div className="nt-surligne inline-block mb-2">
          <span className="nt-display nt-mono text-5xl md:text-6xl" style={{ color: C.ink }}>
            {eur0(net)}
          </span>
        </div>
        <p className="text-sm md:text-base max-w-md leading-relaxed" style={{ color: C.muted }}>
          Sur {eur(solde)} en compte, {eur0(tva + cotis + impots)} restent réservés à l&apos;État.
          {netHidden ? " Estimation indicative." : " Le reste, c&apos;est à toi."}
        </p>
        {confiance && (
          <div className="mt-3">
            <StatutConfiance confiance={confiance} detail />
          </div>
        )}
        {loading && (
          <div className="mt-3 text-xs" style={{ color: C.muted }} aria-busy="true" aria-live="polite">
            Chargement de ton dossier…
          </div>
        )}
      </section>

      {/* 2 CTAs primaires max — masqués si ops pro hors modules (rare) */}
      {showProCtas && (
      <div className="nt-enter nt-enter-delay-2 grid grid-cols-2 gap-3 mb-8">
        <button
          onClick={onNouvelleFacture}
          className="nt-action p-4 rounded-2xl text-left min-h-[7.5rem]"
          style={{ background: C.brand, color: C.onBrand }}
        >
          <Plus size={20} className="mb-5" aria-hidden="true" />
          <div className="font-medium text-base">{invoiceVerb}</div>
          <div className="text-xs opacity-70 mt-0.5">{invoiceHint}</div>
        </button>
        <button
          onClick={onScan}
          className="nt-action p-4 rounded-2xl text-left min-h-[7.5rem]"
          style={{ background: C.surface, border: `1px solid rgba(20,22,31,0.08)`, color: C.ink }}
        >
          <Camera size={20} className="mb-5" aria-hidden="true" />
          <div className="font-medium text-base">Scanner</div>
          <div className="text-xs mt-0.5" style={{ color: C.muted }}>
            {scanHint}
          </div>
        </button>
      </div>
      )}

      {/* Composition argent — interaction, chrome léger */}
      <section className="nt-enter nt-enter-delay-3 mb-8" aria-label="Répartition de ton argent">
        <div className="md:flex md:gap-8 md:items-center">
          <div className="flex gap-4 items-stretch md:w-1/2">
            <div
              className="w-14 md:w-16 rounded-2xl overflow-hidden flex flex-col justify-end"
              style={{ height: 248, background: "rgba(20,22,31,0.04)" }}
              aria-hidden="true"
            >
              {couches.map((c) => (
                <button
                  key={c.cle}
                  onClick={() => setCouche(couche === c.cle ? null : c.cle)}
                  className="nt-couche w-full"
                  style={{
                    height: monte ? `${Math.min(100, Math.max(0, (c.montant / reference) * 100))}%` : 0,
                    flexShrink: 0,
                    background: c.couleur,
                    opacity: couche && couche !== c.cle ? 0.35 : 1,
                  }}
                  aria-pressed={couche === c.cle}
                  aria-label={`${c.label} — ${eur(c.montant)}`}
                />
              ))}
            </div>
            <div className="flex-1 flex flex-col justify-between py-0.5" style={{ height: 248 }}>
              {couches.map((c) => (
                <button
                  key={c.cle}
                  onClick={() => setCouche(couche === c.cle ? null : c.cle)}
                  className="text-left w-full py-1"
                  aria-pressed={couche === c.cle}
                >
                  <div className="flex items-center gap-2">
                    <span className="inline-block rounded-full" style={{ width: 8, height: 8, background: c.couleur }} />
                    <span className="text-sm font-medium" style={{ color: C.ink }}>
                      {c.label}
                    </span>
                  </div>
                  <div className="nt-mono text-base pl-4" style={{ color: c.cle === "toi" ? C.mine : C.muted }}>
                    {eur(c.montant)}
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-5 md:mt-0 md:w-1/2">
            <div
              className="rounded-2xl p-4 text-sm nt-detail"
              style={{
                background: detail ? C.surface : "transparent",
                color: C.ink,
                minHeight: 72,
                border: detail ? `1px solid rgba(20,22,31,0.06)` : "1px solid transparent",
              }}
              aria-live="polite"
            >
              {detail ? (
                <>
                  <strong className="block mb-1">{detail.label}</strong>
                  {detail.phrase}
                </>
              ) : (
                <span style={{ color: C.muted }}>Touche une barre pour savoir à qui appartient cet argent.</span>
              )}
            </div>
            {!netHidden && netBloc?.projection?.netDisponibleFinAnneeIndicatif != null && (
              <p className="text-xs mt-3" style={{ color: C.muted }}>
                Projection fin d&apos;année (indicative) : {eur0(netBloc.projection.netDisponibleFinAnneeIndicatif)} —{" "}
                {netBloc.projection.label}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Secondaire : tâches / alertes — liste sans carte */}
      {tachesVisibles.length > 0 && (
        <section className="mb-6" aria-label="À faire">
          <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
            À faire
          </div>
          <ul className="space-y-3">
            {tachesVisibles.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => t.nav && onNav(t.nav)}
                  className="w-full text-left text-sm flex items-start gap-2.5 min-h-[44px]"
                  style={{ color: t.severity === "urgent" ? C.alert : C.ink }}
                >
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>{t.title}</strong>
                    {t.detail ? ` — ${t.detail}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {alertesVisibles.length > 0 && tachesVisibles.length === 0 && (
        <section className="mb-6" aria-label="Jovatax Alert">
          <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
            Jovatax Alert
          </div>
          <ul className="space-y-3">
            {alertesVisibles.map((a) => (
              <li key={a.id} className="text-sm flex items-start gap-2.5" style={{ color: a.severity === "urgent" ? C.alert : C.l1 }}>
                <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>{a.title}</strong> — {a.message}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tertiaire */}
      <div className="space-y-5 pt-2" style={{ borderTop: `1px solid rgba(20,22,31,0.06)` }}>
        {enAttente.length > 0 && (
          <button
            type="button"
            onClick={() => onNav("factures")}
            className="w-full flex items-center justify-between gap-3 text-left py-1 min-h-[48px]"
          >
            <div>
              <div className="font-medium text-sm" style={{ color: C.ink }}>
                {cetteSemaine.length > 0
                  ? `${eur(montantCetteSemaine)} attendus cette semaine`
                  : `${eur(montantEnAttenteTotal)} en attente de paiement`}
              </div>
              <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                {enAttente.length} facture{enAttente.length > 1 ? "s" : ""} pas encore payée
                {enAttente.length > 1 ? "s" : ""}
              </div>
            </div>
            <ChevronRight size={18} style={{ color: C.muted }} aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNav("impots")}
          className="w-full flex items-center justify-between text-left py-1 min-h-[48px]"
        >
          <div className="flex items-center gap-3">
            <Clock size={18} style={{ color: C.ink }} aria-hidden="true" />
            <div>
              <div className="font-medium text-sm" style={{ color: C.ink }}>
                {prochaine.titre}
              </div>
              <div className="text-xs" style={{ color: C.muted }}>
                Dans {prochaine.j} jours · à mettre de côté
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ color: C.muted }} aria-hidden="true" />
        </button>

        <div>
          <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
            Ce trimestre
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Facturé", facture],
              ["Encaissé", encaisse],
              ["Tu attends", attente],
            ].map(([l, v]) => (
              <div key={l}>
                <div className="text-xs mb-1" style={{ color: C.muted }}>
                  {l}
                </div>
                <div className="nt-mono text-base" style={{ color: l === "Tu attends" && v > 0 ? C.alert : C.ink }}>
                  {eur0(v)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------- écran : factures ------------------------ */

function Factures({
  factures,
  onRelancer,
  onNouvelle,
  onNouveauDevis,
  onConvertirDevis,
  onAccepterDevis,
  onPeppolSend,
  onArchiver,
  peppolEdgeEnabled = false,
  plan = "essentiel",
  cabinetRoles = null,
  userId = null,
}) {
  const [filtre, setFiltre] = useState("toutes");
  const roles =
    cabinetRoles ||
    resolveCabinetRoles({ authenticated: true, ownsClientDossier: true });
  const acceptMode = quoteAcceptMode(plan);
  const canConvert = canConvertQuoteToInvoice(plan);
  const showTrailHash = canViewQuoteHashTrail(plan) && showLegalValidationChrome();
  const invoices = onlyRevenueInvoices(factures);
  const liste = factures.filter((f) => {
    if (filtre === "impayées") return isRevenueInvoice(f) && f.statut !== "payée";
    if (filtre === "devis") return isQuote(f);
    return true;
  });
  const du = invoices.filter((f) => f.statut !== "payée").reduce((s, f) => s + f.ht * 1.21, 0);

  return (
    <div className="nt-enter">
      <div className="flex items-start justify-between gap-3 mb-2">
        <Titre eyebrow="Suivi des paiements">Factures</Titre>
        <div className="flex flex-col gap-2 shrink-0">
          <button
            type="button"
            onClick={onNouvelle}
            className="nt-action rounded-2xl px-4 py-3 text-sm font-medium flex items-center gap-1.5 min-h-[48px]"
            style={{ background: C.brand, color: C.onBrand }}
            data-testid="facture-new-invoice"
          >
            <Plus size={16} aria-hidden="true" /> Facture
          </button>
          {onNouveauDevis && (
            <button
              type="button"
              onClick={onNouveauDevis}
              className="nt-action rounded-2xl px-4 py-2.5 text-sm font-medium flex items-center gap-1.5 min-h-[44px]"
              style={{ background: C.surface, color: C.ink, border: "1px solid rgba(20,22,31,0.08)" }}
              data-testid="facture-new-quote"
            >
              <Plus size={16} aria-hidden="true" /> Devis
            </button>
          )}
        </div>
      </div>

      {du > 0 && (
        <div className="mb-5 flex items-start gap-3 py-1">
          <AlertTriangle size={18} className="shrink-0 mt-1" style={{ color: C.alert }} aria-hidden="true" />
          <div>
            <div className="nt-mono text-xl" style={{ color: C.ink }}>
              {eur(du)}
            </div>
            <div className="text-xs mt-0.5" style={{ color: C.muted }}>
              chez tes clients, pas encore sur ton compte
            </div>
          </div>
        </div>
      )}

      <div
        className="mb-5 text-xs leading-relaxed"
        style={{ color: C.l1 }}
        role="status"
        data-testid="peppol-beta-status"
      >
        <strong>Peppol :</strong> {PEPPOL_BETA_STATUS}. {PEPPOL_EMISSION_UNAVAILABLE}
      </div>

      <div className="flex gap-2 mb-5 flex-wrap">
        {["toutes", "devis", "impayées"].map((f) => (
          <button
            key={f}
            onClick={() => setFiltre(f)}
            aria-pressed={filtre === f}
            className="rounded-full px-4 py-2 text-sm capitalize min-h-[44px]"
            style={{
              background: filtre === f ? C.brand : "transparent",
              color: filtre === f ? "#fff" : C.muted,
              border: `1px solid ${filtre === f ? C.brand : "rgba(20,22,31,0.1)"}`,
            }}
            data-testid={`facture-filter-${f}`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="space-y-0 divide-y" style={{ borderColor: "rgba(20,22,31,0.06)" }}>
        {liste.length === 0 && (
          <div className="py-8 text-sm" style={{ color: C.muted }}>
            Aucun document dans ce filtre.
          </div>
        )}
        {liste.map((f) => (
          <div key={f.id} className="py-4 first:pt-0" data-testid={`facture-row-${f.id}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium truncate" style={{ color: C.ink }}>
                  {f.client}
                </div>
                {f.objet && (
                  <div className="text-xs truncate mt-0.5" style={{ color: C.ink, opacity: 0.75 }}>
                    {f.objet}
                  </div>
                )}
                <div className="text-xs mt-1 flex items-center gap-1.5 flex-wrap" style={{ color: C.muted }}>
                  <span>
                    {f.id}
                    {isQuote(f)
                      ? ` · devis du ${jour(f.date)}${
                          isAcceptedQuote(f) && f.acceptedBy
                            ? ` · accepté par ${f.acceptedBy}`
                            : ""
                        }${f.convertedToInvoiceId ? ` · → ${f.convertedToInvoiceId}` : ""}`
                      : ` · émise le ${jour(f.date)} · échéance ${jour(f.echeance)}`}
                    {f.sourceQuoteId ? ` · depuis ${f.sourceQuoteId}` : ""}
                  </span>
                  {f.peppol && (
                    <span
                      className="nt-status nt-status--estimate"
                      title={
                        showLegalValidationChrome()
                          ? f.peppolBlockedReason ||
                            (f.peppolApMessageId ? `AP ${f.peppolApMessageId}` : PEPPOL_BETA_STATUS)
                          : undefined
                      }
                      data-testid="peppol-invoice-badge"
                      style={{
                        background: f.peppolApMessageId ? C.mineSoft : C.estimateSoft,
                        color: f.peppolApMessageId ? C.mine : C.l1,
                      }}
                    >
                      {peppolInvoiceBadgeLabel(f)}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="nt-mono" style={{ color: C.ink }}>
                  {eur(f.ht * (1 + (Number(f.tva) || 21) / 100))}
                </div>
                <div className="mt-1.5 flex justify-end">
                  <Pastille statut={f.statut} />
                </div>
              </div>
            </div>
            {isQuote(f) &&
              f.statut === "devis" &&
              onAccepterDevis &&
              gateQuoteAction({
                plan,
                roles,
                userId,
                quote: f,
                action: "accept",
              }).ok && (
              <button
                type="button"
                onClick={() => onAccepterDevis(f)}
                className="nt-action mt-3 w-full rounded-xl py-3 text-sm font-medium min-h-[48px]"
                style={{ background: C.brand, color: C.onBrand }}
                data-testid={`quote-accept-${f.id}`}
              >
                {acceptMode === "canvas" ? "Faire accepter (signature)" : "Accepter le devis"}
              </button>
            )}
            {isQuote(f) && isAcceptedQuote(f) && (
              <div className="mt-2 text-xs" style={{ color: C.muted }} data-testid={`quote-accepted-meta-${f.id}`}>
                Accepté
                {f.acceptedBy ? ` par ${f.acceptedBy}` : ""}
                {f.acceptedAt ? ` · ${jour(f.acceptedAt.slice(0, 10))}` : ""}
                {f.pdfLocked ? " · PDF verrouillé" : ""}
                {f.signatureMethod === "simple_accept" ? " · acceptation simple" : ""}
                {showTrailHash && f.pdfHash ? (
                  <span className="block mt-1 nt-mono" data-testid={`quote-pdf-hash-${f.id}`}>
                    hash {f.pdfHash.slice(0, 12)}…
                  </span>
                ) : null}
              </div>
            )}
            {isQuote(f) &&
              (f.statut === "devis" || isAcceptedQuote(f)) &&
              onConvertirDevis &&
              canConvert && (
              <button
                type="button"
                onClick={() => onConvertirDevis(f)}
                className="nt-action mt-3 w-full rounded-xl py-3 text-sm font-medium min-h-[48px]"
                style={{
                  background: isAcceptedQuote(f) ? C.brand : C.surface,
                  color: isAcceptedQuote(f) ? "#fff" : C.ink,
                  border: isAcceptedQuote(f) ? undefined : `1px solid rgba(20,22,31,0.08)`,
                }}
                data-testid={`quote-convert-${f.id}`}
              >
                Convertir en facture
              </button>
            )}
            {isQuote(f) &&
              (f.statut === "devis" || isAcceptedQuote(f)) &&
              onConvertirDevis &&
              !canConvert && (
              <div
                className="mt-3 w-full rounded-xl py-2.5 text-sm text-center"
                style={{ color: C.muted }}
                role="status"
                data-testid={`quote-convert-locked-${f.id}`}
              >
                Conversion devis→facture dès Pro
              </div>
            )}
            {f.peppol && isPremiumLike(plan) && !f.peppolApMessageId && !isQuote(f) && (
              peppolEdgeEnabled && onPeppolSend ? (
                <button
                  type="button"
                  onClick={() => onPeppolSend(f)}
                  className="nt-action mt-3 w-full rounded-xl py-3 text-sm font-medium min-h-[44px]"
                  style={{ background: C.surface, color: C.ink, border: `1px solid rgba(20,22,31,0.08)` }}
                  title="Tentative sandbox — jamais de faux succès sans apMessageId"
                >
                  Tenter Peppol sandbox (expérimental)
                </button>
              ) : (
                <div className="mt-3 w-full rounded-xl py-2.5 text-sm text-center" style={{ color: C.muted }} role="status">
                  Émission Peppol bloquée — {PEPPOL_BETA_STATUS}
                </div>
              )
            )}
            {!isQuote(f) &&
              (f.statut === "en retard" || f.statut === "relancée" || f.statut === "relance_bloquee") && (
              <button
                onClick={() => onRelancer(f)}
                disabled={f.statut === "relancée" || f.statut === "relance_bloquee"}
                className="nt-action nt-confirm-pulse mt-3 w-full rounded-xl py-3 text-sm font-medium flex items-center justify-center gap-2 min-h-[48px]"
                style={{
                  background: f.statut === "relancée" || f.statut === "relance_bloquee" ? C.estimateSoft : C.alertSoft,
                  color: f.statut === "relancée" || f.statut === "relance_bloquee" ? C.muted : C.alert,
                }}
              >
                {f.statut === "relance_bloquee" ? (
                  <>
                    <AlertTriangle size={15} aria-hidden="true" /> Relance BLOCKED (pas d&apos;e-mail)
                  </>
                ) : f.statut === "relancée" ? (
                  <>
                    <Check size={15} aria-hidden="true" /> Marquée comme relancée (local)
                  </>
                ) : (
                  <>
                    <Mail size={15} aria-hidden="true" /> Marquer comme à relancer
                  </>
                )}
              </button>
            )}
            {onArchiver && (
              <button
                type="button"
                onClick={() => onArchiver(f)}
                className="mt-2 w-full rounded-xl py-2.5 text-xs min-h-[44px]"
                style={{ color: C.muted }}
              >
                Archiver
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------- écran : dépenses ------------------------ */

function Depenses({ depenses, tvaRecuperable, onScan, onUpload, onManuel }) {
  const totalTva = tvaRecuperable ?? depenses.reduce((s, d) => s + d.tva, 0);

  return (
    <div className="nt-enter">
      <Titre eyebrow="Tes achats professionnels">Dépenses</Titre>

      <button
        onClick={onScan}
        className="nt-action w-full rounded-2xl p-5 mb-3 flex flex-col items-center gap-2 min-h-[96px]"
        style={{ background: C.brand, color: C.onBrand }}
      >
        <Camera size={26} aria-hidden="true" />
        <span className="font-medium">Scanner</span>
        <span className="text-xs opacity-70">Caméra ou galerie · OCR réel · tu valides</span>
      </button>

      <div className="grid grid-cols-2 gap-2 mb-6">
        <button
          onClick={onUpload}
          className="nt-action rounded-2xl py-3.5 text-sm font-medium flex items-center justify-center gap-2 min-h-[48px]"
          style={{ background: C.surface, border: `1px solid rgba(20,22,31,0.08)`, color: C.ink }}
        >
          <Upload size={15} aria-hidden="true" /> Importer
        </button>
        <button
          onClick={onManuel}
          className="nt-action rounded-2xl py-3.5 text-sm font-medium flex items-center justify-center gap-2 min-h-[48px]"
          style={{ background: C.surface, border: `1px solid rgba(20,22,31,0.08)`, color: C.ink }}
        >
          <Pencil size={15} aria-hidden="true" /> À la main
        </button>
      </div>

      <div className="flex items-center justify-between mb-5 py-1">
        <div className="text-sm" style={{ color: C.ink }}>
          TVA récupérable ce trimestre
        </div>
        <div className="nt-mono font-medium" style={{ color: C.mine }}>
          + {eur(totalTva)}
        </div>
      </div>

      <DepensesExceptionsQueue depenses={depenses} jour={jour} eur={eur} colors={C} />

      <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
        Juillet — août 2026
      </div>
      <div className="divide-y" style={{ borderColor: "rgba(20,22,31,0.06)" }}>
        {depenses.length === 0 && (
          <div className="py-8 text-sm" style={{ color: C.muted }}>
            Aucune dépense pour l&apos;instant. Scanne un ticket pour proposer un brouillon d&apos;écriture.
          </div>
        )}
        {depenses.map((d) => (
          <div key={d.id} className="py-4 flex items-center justify-between gap-3 first:pt-2">
            <div className="min-w-0">
              <div className="font-medium truncate" style={{ color: C.ink }}>
                {d.marchand}
              </div>
              <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                {jour(d.date)} · {d.note}
                {d.source ? ` · ${d.source}` : ""}
                {d.ocrConfidence != null ? ` · OCR ${Math.round(d.ocrConfidence * 100)} %` : ""}
                {d.deduct < 1 && ` · déductible à ${Math.round(d.deduct * 100)} %`}
                {d.draftJournal?.status === "DRAFT" && d.draftJournal?.acceptedAt
                  ? " · écriture proposée (brouillon)"
                  : d.draftJournal
                    ? " · brouillon à revoir"
                    : ""}
              </div>
            </div>
            <div className="nt-mono shrink-0 text-right" style={{ color: C.ink }}>
              <div>{eur(d.ttc)}</div>
              {d.draftJournal?.status === "DRAFT" && (
                <div className="text-[10px] mt-0.5" style={{ color: C.brand }}>
                  BROUILLON
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------- confiance, contrôle et conseils --------------------- */

const STATUT_STYLE = STATUS_VISUAL;

function StatutConfiance({ confiance, detail = false }) {
  if (!confiance) return null;
  const st = STATUT_STYLE[confiance.status] || STATUT_STYLE.ESTIMATE;
  const raisons = (confiance.reasons || []).filter((r) => r.status === confiance.status).slice(0, 2);
  return (
    <div className={`rounded-xl px-3 py-2 text-xs ${st.className || ""}`} style={{ background: st.fond, color: st.texte }}>
      <div className="flex items-center gap-1.5 font-medium">
        <ShieldCheck size={13} aria-hidden="true" /> {st.label}
        {STATUS_MESSAGES[confiance.status] ? ` · ${STATUS_MESSAGES[confiance.status]}` : ""}
      </div>
      {detail && raisons.length > 0 && (
        <ul className="mt-1 space-y-0.5 opacity-90">
          {raisons.map((r) => (
            <li key={r.reason}>{r.reason}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ControleDocument({ controle }) {
  const flags = controle.flags || [];
  const explanations = controle.explanations || [];
  if (!flags.length && !explanations.length) {
    return (
      <div className="flex items-center gap-2 text-xs mb-4" style={{ color: C.mine }}>
        <ShieldCheck size={14} /> Jovatax Check : rien à signaler.
      </div>
    );
  }
  return (
    <div className="rounded-2xl p-4 mb-4" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="nt-eyebrow" style={{ color: C.muted }}>Jovatax Check</div>
        {controle.overallStatus && (
          <span className="text-[10px] uppercase tracking-wide font-medium" style={{ color: C.muted }}>{controle.overallStatus}</span>
        )}
      </div>
      {explanations.length > 0 && (
        <ul className="space-y-1 mb-2 text-xs" style={{ color: C.l1 }}>
          {explanations.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {flags.length > 0 && (
        <ul className="space-y-1.5">
          {flags.map((f) => (
            <li key={f.code + f.message} className="flex items-start gap-2 text-xs" style={{ color: f.severity === "warning" ? C.alert : C.l1 }}>
              <AlertTriangle size={13} className="shrink-0 mt-0.5" /> {f.message}
            </li>
          ))}
        </ul>
      )}
      <div className="text-xs mt-2" style={{ color: C.muted }}>
        Estimation — pas un avis fiscal définitif. Le document reste classable.
      </div>
    </div>
  );
}

function ConseilsFiscaux({ tableau, conseils, profil, plan, onRepondre, onUpgrade, onOpenSimulation, revenueLabel = "chiffre d'affaires estimé" }) {
  const annuel = tableau.result.analysis.annual;
  const questions = missingFor(profil, "tax").slice(0, 3);
  const items = conseils?.result.items.filter((i) => i.type !== "missing") || [];
  const detail = canUse(plan, "ipp_detail");
  return (
    <Carte className="p-4 md:p-5 mb-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <div className="nt-eyebrow" style={{ color: C.muted }}>
            Ton année en cours
          </div>
          <div className="nt-display text-xl mt-1" style={{ color: C.ink }}>
            {eur(annuel.provision)} à prévoir
          </div>
          <div className="text-xs mt-0.5" style={{ color: C.muted }}>
            {eur(annuel.incomeTax)} d'impôt + {eur(annuel.socialContributions)} de cotisations, sur {eur(annuel.revenue)} de {revenueLabel}
          </div>
        </div>
        <Sparkles size={18} style={{ color: C.ink }} />
      </div>
      <StatutConfiance confiance={tableau.confidence} detail />

      {detail ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
          {[
            ["Bénéfice imposable", annuel.ipp.taxableIncome],
            ["Impôt de base", annuel.ipp.baseTax],
            ["Quotité exemptée", -annuel.ipp.exemptReduction],
            ["Taxe communale", annuel.ipp.communalTax],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl p-2.5" style={{ background: C.paper }}>
              <div className="text-xs" style={{ color: C.muted }}>
                {l}
              </div>
              <div className="nt-mono text-sm" style={{ color: C.ink }}>
                {eur(v)}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {questions.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-medium mb-1.5" style={{ color: C.ink }}>
            Pour affiner
          </div>
          <ul className="space-y-1">
            {questions.map((q) => (
              <li key={q.field} className="text-xs" style={{ color: C.muted }}>
                • {q.question}
              </li>
            ))}
          </ul>
          <button onClick={onRepondre} className="text-xs mt-2 underline underline-offset-2" style={{ color: C.ink }}>
            Répondre à l'assistant
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-4 space-y-2">
          {items.map((i) => (
            <div key={i.id} className="rounded-xl p-3" style={{ background: i.type === "alert" ? "#FBE9E6" : C.paper }}>
              <div className="text-sm font-medium" style={{ color: i.type === "alert" ? C.alert : C.ink }}>
                {i.title}
              </div>
              <div className="text-xs mt-0.5" style={{ color: C.l1 }}>
                {i.message}
              </div>
            </div>
          ))}
        </div>
      )}
      {isPremiumLike(plan) && onOpenSimulation && (
        <button
          type="button"
          className="mt-4 w-full rounded-xl py-2.5 text-sm font-medium"
          style={{ background: C.brand, color: C.onBrand }}
          onClick={onOpenSimulation}
        >
          Ouvrir « Et si… » (simulation)
        </button>
      )}
      {conseils?.result.hiddenForPlan > 0 && (
        <div className="mt-3">
          <LockedFeature
            title="Conseils et simulations"
            description={`${conseils.result.hiddenForPlan} conseil${conseils.result.hiddenForPlan > 1 ? "s" : ""} chiffré${conseils.result.hiddenForPlan > 1 ? "s" : ""} de plus avec l'offre Premium (épargne-pension, achats, frais réels…).`}
            required="Premium"
            onUpgrade={onUpgrade}
          />
        </div>
      )}
    </Carte>
  );
}

/* ---------------------------- écran : assistant --------------------------- */

function Assistant({
  plan,
  profil,
  factures,
  depenses,
  documentCourant,
  onProfil,
  onRelancer,
  onUpgrade,
  primarySituation,
  modules,
  secondarySituations,
  nombreBiens,
  onOpenModule,
  userId = null,
  onToast = null,
}) {
  const chatMeta = useMemo(
    () => ({
      primarySituation,
      modules,
      secondarySituations,
      nombreBiens,
      userId: userId || undefined,
    }),
    [primarySituation, modules, secondarySituations, nombreBiens, userId]
  );
  const persistFail = (err) => {
    const msg = err?.message || String(err || "erreur");
    onToast?.(`Mémoire assistant non synchronisée : ${msg}`);
  };
  const [memory, setMemory] = useState(() => (userId ? emptyMemory(userId) : null));
  const [threadId, setThreadId] = useState(null);
  const [etat, setEtat] = useState(() =>
    createChatState({ profile: profil, plan, memory: userId ? emptyMemory(userId) : undefined, ...chatMeta })
  );
  const [messages, setMessages] = useState([{ de: "jovatax", texte: WELCOME_BETA }]);
  const [saisie, setSaisie] = useState("");
  const [quotaInfo, setQuotaInfo] = useState(null);
  const [localExchanges, setLocalExchanges] = useState([]);
  const finRef = React.useRef(null);
  const suggestions = useMemo(() => suggestionsForState({ ...etat, profile: profil, ...chatMeta }), [etat, profil, chatMeta]);
  const aiStatus = assistantAiProviderStatus();
  const perso = personalizationForPlan(plan);

  useEffect(() => {
    setEtat((e) => ({ ...e, profile: profil, plan, memory: memory || undefined, ...chatMeta }));
  }, [profil, plan, chatMeta, memory]);
  useEffect(() => {
    finRef.current?.scrollIntoView?.({ behavior: "auto", block: "end" });
  }, [messages]);

  useEffect(() => {
    if (!userId) {
      setQuotaInfo(computeQuotaStatus(localExchanges, plan));
      return;
    }
    let cancelled = false;
    fetchAiQuotaStatus({ persistence: true })
      .then((q) => {
        if (!cancelled) setQuotaInfo(q);
      })
      .catch(() => {
        if (!cancelled) setQuotaInfo(computeQuotaStatus(localExchanges, plan));
      });
    return () => {
      cancelled = true;
    };
  }, [userId, plan, localExchanges]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const mem = await loadAssistantMemory(userId);
        const thread = await loadOrCreateThread(userId);
        if (cancelled) return;
        setMemory(mem);
        setThreadId(thread.threadId);
        const summary = memoryReconnectSummary(mem, userId);
        const restored = (thread.messages || [])
          .filter((m) => m.role === "user" || m.role === "assistant")
          .slice(-20)
          .map((m) => ({
            de: m.role === "user" ? "toi" : "jovatax",
            texte: m.content,
            reponse: m.meta?.reply || undefined,
          }));
        if (restored.length) {
          setMessages([{ de: "jovatax", texte: summary }, ...restored]);
        } else {
          setMessages([{ de: "jovatax", texte: `${WELCOME_BETA}\n\n${summary}` }]);
        }
      } catch {
        /* mémoire optionnelle si migration pas encore appliquée */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const envoyer = async (texte) => {
    const q = texte.trim();
    if (!q) return;
    const idempotencyKey = `ex-${userId || "local"}-${Date.now()}-${q.slice(0, 24).replace(/\s+/g, "_")}`;
    const consumed = await consumeAiExchange({
      userId: userId || undefined,
      plan,
      idempotencyKey,
      messagePreview: q,
      localExchanges,
      persistence: !!userId,
    });
    if (consumed.exchanges) setLocalExchanges(consumed.exchanges);
    if (consumed.quota) setQuotaInfo(consumed.quota);
    if (!consumed.ok && consumed.reason === "quota_exceeded") {
      const msg =
        consumed.quota?.message ||
        "Limite d'échanges IA atteinte pour ta formule. L'historique est conservé — passe à une offre supérieure pour continuer.";
      setMessages((m) => [
        ...m,
        { de: "toi", texte: q },
        {
          de: "jovatax",
          texte: msg,
          reponse: {
            blocked: true,
            phase: "blocked",
            premiumRequired: true,
            confidence: { status: "ESTIMATE", message: "Quota IA", reasons: [] },
            actions: onUpgrade
              ? [{ kind: "ask", label: "Voir les formules", payload: { prompt: "upgrade" } }]
              : [],
          },
        },
      ]);
      setSaisie("");
      if (onUpgrade) {
        /* suggest upgrade without deleting history */
      }
      return;
    }
    if (!consumed.ok && consumed.reason === "server_unavailable" && userId) {
      setMessages((m) => [
        ...m,
        {
          de: "jovatax",
          texte: "Quota IA serveur temporairement indisponible — aucun échange compté ni inventé. Réessaie dans un instant.",
          reponse: { blocked: true, phase: "blocked" },
        },
      ]);
      return;
    }
    const contexte = {
      factures,
      depenses,
      currentDocument: /facture|ticket|cette dépense/i.test(q) && !/\d/.test(q) ? documentCourant : undefined,
      today: new Date().toISOString().slice(0, 10),
    };
    const { reply, state } = respond(q, { ...etat, ...chatMeta, memory: memory || undefined, app: contexte });
    setEtat(state);
    setMessages((m) => [...m, { de: "toi", texte: q }, { de: "jovatax", texte: reply.text, reponse: reply }]);
    setSaisie("");
    if (userId && memory) {
      try {
        const nextMem = applyChatTurnToMemory(memory, userId, {
          userMessage: q,
          reply,
          chatState: state,
        });
        setMemory(nextMem);
        void saveAssistantMemory(nextMem).catch(persistFail);
      } catch (err) {
        persistFail(err);
      }
    }
    if (userId && threadId) {
      void appendAssistantMessage(userId, threadId, "user", q).catch(persistFail);
      void appendAssistantMessage(userId, threadId, "assistant", reply.text, {
        reply: { confidence: reply.confidence, phase: reply.phase, intent: reply.intent },
      }).catch(persistFail);
    }
  };

  const runChatAction = (action) => {
    if (!action) return;
    if (action.kind === "ask" && action.payload?.prompt) {
      envoyer(action.payload.prompt);
      return;
    }
    if (action.kind === "complete_field") {
      if (action.payload?.question) {
        setMessages((m) => [
          ...m,
          {
            de: "jovatax",
            texte: `${action.payload.question}\n\nTu peux répondre ici, ou ouvrir le module pour compléter.`,
            reponse: {
              confidence: { status: "MISSING_INFORMATION", message: "Il manque une information.", reasons: [] },
              phase: "proposal",
              actions: action.payload?.module
                ? [{ kind: "open_module", label: "Ouvrir le module", payload: { module: action.payload.module } }]
                : [],
            },
          },
        ]);
      }
      if (action.payload?.module && onOpenModule) onOpenModule(action.payload.module);
      return;
    }
    if (action.kind === "open_module" && action.payload?.module && onOpenModule) {
      onOpenModule(action.payload.module);
    }
  };

  const confirmer = (action) => {
    let nextFactures = factures;
    if (action.kind === "remind_invoice") {
      const inv = factures.find((f) => f.id === action.payload.id);
      const mark = localReminderMark({
        plan,
        invoiceId: action.payload.id,
        clientEmail: inv?.clientEmail || inv?.email,
      });
      // Jamais « relancée » sans provider e-mail — statut honnête BLOCKED.
      nextFactures = factures.map((f) =>
        f.id === action.payload.id
          ? { ...f, statut: mark.invoiceStatus === "relance_prete" ? "relancée" : "relance_bloquee", reminderBlock: mark.reason }
          : f
      );
      onRelancer(action.payload.id);
    }
    let nextProfil = profil;
    if (action.kind === "save_profile") {
      nextProfil = Object.entries(action.payload).reduce((p, [k, v]) => setField(p, k, v, { source: "chat" }), profil);
      onProfil(nextProfil);
    }
    const r = confirmAction(etat, action.id, {
      workspaceAfter: { profile: nextProfil, factures: nextFactures, depenses },
    });
    setEtat(r.state);
    if (userId && memory && r.action) {
      let nextMem = memory;
      if (r.action.kind === "save_profile" && r.verified) {
        nextMem = mergeConfirmedFacts(nextMem, userId, r.action.payload);
      }
      nextMem = recordDecision(nextMem, userId, {
        id: r.action.id,
        kind: r.action.kind,
        label: r.action.label,
        verified: !!r.verified,
      });
      const pendingTasks = (nextMem.workState?.pendingTasks || []).map((t) =>
        t.id === r.action.id
          ? {
              ...t,
              status: r.verified ? "done" : "pending",
              note: r.verified ? "Exécuté et vérifié" : "Confirmé sans vérification complète",
            }
          : t
      );
      nextMem = mergeWorkState(nextMem, userId, {
        pendingTasks,
        leftOffSummary: r.verified
          ? `Dernière action vérifiée : ${r.action.label}`
          : `Dernière action confirmée (estimation) : ${r.action.label}`,
      });
      setMemory(nextMem);
      void saveAssistantMemory(nextMem).catch(persistFail);
    }
    setMessages((m) => [
      ...m.map((x) => (x.reponse?.pendingAction?.id === action.id ? { ...x, fait: true } : x)),
      { de: "jovatax", texte: r.text, reponse: { phase: r.phase, confidence: { status: r.verified ? "CONFIRMED" : "ESTIMATE", message: r.phase, reasons: [] } } },
    ]);
  };
  const annuler = (action) => {
    const r = cancelAction(etat, action.id);
    setEtat(r.state);
    setMessages((m) => [...m.map((x) => (x.reponse?.pendingAction?.id === action.id ? { ...x, fait: true } : x)), { de: "jovatax", texte: r.text }]);
  };

  return (
    <div className="nt-enter">
      <Titre eyebrow="Copilote compta & fiscalité BE">Assistant</Titre>
      <p className="text-xs mb-4 leading-relaxed" style={{ color: C.muted }}>
        Spécialiste belge (IPP, TVA, cotisations) · moteurs Jovatax — {aiStatus.reason} Je raisonne avec ton dossier ;
        une action sensible demande ta confirmation (journal d&apos;audit).
        {isPremiumTier(plan)
          ? " Standard Plus (29 €) : conversation riche ; Pro+ : plus d'autonomie."
          : " Standard Plus (29 €) débloque la conversation riche ; Pro+ ajoute plus d'autonomie."}{" "}
        {perso.label}.
        {quotaInfo && (
          <>
            {" "}
            {quotaInfo.unlimited
              ? `Fair use Pro+ (${quotaInfo.used || 0} / 5 h).`
              : `${quotaInfo.remaining ?? "?"} restant(s)${
                  quotaInfo.resetsAt ? ` · reset ~${new Date(quotaInfo.resetsAt).toLocaleTimeString("fr-BE")}` : ""
                }.`}
          </>
        )}
      </p>

      <div className="space-y-4 max-h-[52vh] md:max-h-[58vh] overflow-y-auto pr-1 mb-4" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={m.de === "toi" ? "flex justify-end" : "flex justify-start"}>
            {m.de === "toi" ? (
              <div className="rounded-2xl px-3.5 py-2.5 text-sm max-w-[88%] whitespace-pre-line" style={{ background: C.brand, color: C.onBrand }}>
                {m.texte}
              </div>
            ) : (
              <article
                className="max-w-[92%] w-full rounded-2xl px-3.5 py-3 text-sm"
                style={{ background: C.surface, border: "1px solid rgba(20,22,31,0.06)", color: C.ink }}
              >
                {(m.reponse?.confidence || m.reponse?.phase) && (
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    {m.reponse?.confidence && (
                      <StatutConfiance confiance={m.reponse.confidence} detail={false} />
                    )}
                    {m.reponse?.phase && (
                      <span className="nt-eyebrow" style={{ color: C.muted }}>
                        {ACTION_PHASE_LABELS[m.reponse.phase] || m.reponse.phase}
                      </span>
                    )}
                  </div>
                )}
                <div className="whitespace-pre-line leading-relaxed">{m.texte}</div>
                {m.reponse?.confidence && m.reponse.confidence.status !== "CONFIRMED" && (
                  <div className="mt-2">
                    <StatutConfiance confiance={m.reponse.confidence} detail />
                  </div>
                )}
                {m.reponse?.outOfScope && m.reponse?.scopeList?.length > 0 && (
                  <div className="mt-2 text-xs" style={{ color: C.muted }}>
                    Hors bêta — vois la liste dans la réponse.
                  </div>
                )}
                {m.reponse?.questions?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {m.reponse.questions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => envoyer(q)}
                        className="rounded-xl px-3 py-2 text-xs text-left min-h-[40px]"
                        style={{ background: C.paper, color: C.ink }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
                {m.reponse?.actions?.length > 0 && (
                  <div className="mt-3 flex flex-col gap-2">
                    {m.reponse.actions.map((a, idx) => (
                      <button
                        key={`${a.kind}-${a.label}-${idx}`}
                        type="button"
                        onClick={() => runChatAction(a)}
                        className="nt-action rounded-xl px-3.5 py-2.5 text-sm font-medium text-left min-h-[44px]"
                        style={{ background: C.brand, color: C.onBrand }}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                )}
                {m.reponse?.pendingAction && !m.fait && (
                  <div className="mt-3 pt-3" style={{ borderTop: "1px solid rgba(20,22,31,0.06)" }}>
                    <div className="text-xs mb-2 font-medium" style={{ color: C.l1 }}>
                      {m.reponse.pendingAction.label}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => confirmer(m.reponse.pendingAction)}
                        className="nt-action nt-confirm-pulse flex-1 rounded-xl px-3 py-2.5 text-sm font-medium min-h-[44px]"
                        style={{ background: C.mine, color: "#fff" }}
                      >
                        Confirmer
                      </button>
                      <button
                        onClick={() => annuler(m.reponse.pendingAction)}
                        className="flex-1 rounded-xl px-3 py-2.5 text-sm min-h-[44px]"
                        style={{ background: C.paper, color: C.ink }}
                      >
                        Non merci
                      </button>
                    </div>
                  </div>
                )}
                {m.reponse?.premiumRequired && (
                  <button
                    onClick={onUpgrade}
                    className="nt-action mt-3 w-full rounded-xl py-2.5 text-sm font-medium min-h-[44px]"
                    style={{ background: C.brand, color: C.onBrand }}
                  >
                    Voir les formules
                  </button>
                )}
              </article>
            )}
          </div>
        ))}
        <div ref={finRef} />
      </div>

      <div className="mb-1.5 text-xs font-medium" style={{ color: C.muted }}>
        Questions guidées
      </div>
      <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
        {suggestions.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => envoyer(s.prompt)}
            className="rounded-full px-3.5 py-2 text-xs shrink-0 min-h-[40px]"
            style={{ background: C.surface, border: "1px solid rgba(20,22,31,0.08)", color: C.ink }}
            title={s.prompt}
          >
            {s.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          envoyer(saisie);
        }}
        className="flex gap-2"
      >
        <input
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder="Ta question…"
          aria-label="Ta question"
          className="flex-1 rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={inputStyle}
        />
        <button
          type="submit"
          disabled={!saisie.trim()}
          className="nt-action rounded-xl px-4 text-sm font-medium flex items-center gap-1.5 min-h-[48px]"
          style={{ background: saisie.trim() ? C.brand : C.line, color: saisie.trim() ? "#fff" : C.muted }}
        >
          <Send size={15} aria-hidden="true" /> Envoyer
        </button>
      </form>
      <p className="text-xs mt-3 leading-relaxed" style={{ color: C.muted }}>
        Les montants viennent des moteurs Jovatax, jamais d&apos;une supposition. Intervat / Peppol / banque : pas d&apos;envoi simulé.
      </p>
    </div>
  );
}

const GRILLES_TVA = [
  ["00", "Opérations à régime particulier"], ["01", "Ventes à 6 %"], ["02", "Ventes à 12 %"], ["03", "Ventes à 21 %"],
  ["44", "Services à des clients européens"], ["45", "Ventes en autoliquidation"], ["46", "Livraisons intracommunautaires"], ["47", "Exportations et autres exemptions"],
  ["48", "Notes de crédit (opérations européennes)"], ["49", "Notes de crédit délivrées"],
  ["81", "Marchandises"], ["82", "Services et biens divers"], ["83", "Investissements"], ["84", "Notes de crédit reçues (UE)"], ["85", "Notes de crédit reçues"],
  ["86", "Achats intracommunautaires"], ["87", "Achats en autoliquidation"], ["88", "Services européens reçus"],
  ["54", "TVA sur tes ventes"], ["55", "TVA due sur tes achats européens"], ["56", "TVA due en autoliquidation"], ["57", "TVA sur importations"],
  ["61", "Régularisations en faveur de l'État"], ["63", "TVA à reverser (notes de crédit reçues)"], ["XX", "Total des taxes dues"],
  ["59", "TVA déductible"], ["62", "Régularisations en ta faveur"], ["64", "TVA à récupérer (notes de crédit délivrées)"], ["YY", "Total des taxes déductibles"],
  ["71", "À payer à l'État"], ["72", "À récupérer de l'État"], ["91", "Acompte de décembre"],
];

function DeclarationTva({ vat, echeance }) {
  const [ouvert, setOuvert] = useState(false);
  const lignes = GRILLES_TVA.filter(([g]) => vat.grids[g] !== undefined);
  const solde = vat.grids["72"] !== undefined ? ["72", vat.grids["72"]] : ["71", vat.grids["71"] ?? 0];
  return (
    <Carte className="p-4 mb-6">
      <button onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} className="w-full flex items-start justify-between gap-3 text-left">
        <div>
          <div className="font-medium" style={{ color: C.ink }}>
            Déclaration TVA · {echeance?.period || "période en cours"}
          </div>
          <div className="text-xs mt-0.5" style={{ color: C.muted }}>
            {vat.periodicity === "mensuelle" ? "Déclaration mensuelle" : "Déclaration trimestrielle"}
            {echeance?.filingDue && echeance.filingDue !== echeance.due
              ? ` · paiement le ${jourLong(echeance.due)}, dépôt le ${jourLong(echeance.filingDue)}`
              : echeance?.due ? ` · dépôt et paiement le ${jourLong(echeance.due)}` : ""}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="nt-mono text-lg" style={{ color: C.ink }}>{eur(solde[1])}</div>
          <div className="text-xs" style={{ color: C.muted }}>grille {solde[0]}</div>
        </div>
      </button>
      {ouvert && (
        <div className="mt-3 pt-3 space-y-1.5" style={{ borderTop: `1px solid ${C.line}` }}>
          {lignes.length === 0 ? (
            <div className="text-xs" style={{ color: C.muted }}>Aucune opération sur la période.</div>
          ) : (
            lignes.map(([g, label]) => (
              <div key={g} className="flex items-center justify-between gap-3 text-xs">
                <span style={{ color: C.muted }}>
                  <span className="nt-mono inline-block w-7" style={{ color: C.ink }}>{g}</span> {label}
                </span>
                <span className="nt-mono shrink-0" style={{ color: C.ink }}>{eur(vat.grids[g])}</span>
              </div>
            ))
          )}
          {vat.refund && (
            <div className="text-xs pt-2" style={{ color: C.muted }}>
              Crédit de {eur(vat.refund.credit)} : remboursé à partir de {eur(vat.refund.threshold)} si tu coches « demande de restitution », sinon reporté.
            </div>
          )}
          <div className="text-xs pt-2" style={{ color: C.muted }}>
            Grilles préparées à partir de tes factures et dépenses. Vérifie-les avant de les reporter sur Intervat.
          </div>
        </div>
      )}
    </Carte>
  );
}

/* -------------------------- écran : impôts ------------------------- */

const celluleCsv = (v) => {
  const t = v === null || v === undefined ? "" : typeof v === "number" ? v.toFixed(2).replace(".", ",") : String(v);
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

// Séparateur « ; » et décimales à virgule : format ouvert tel quel par Excel en Belgique.
function dossierCsv({ factures = [], depenses = [], chiffres }) {
  const lignes = [];
  const ajout = (...cols) => lignes.push(cols.map(celluleCsv).join(";"));
  ajout("jovatax · dossier pour ton comptable", new Date().toISOString().slice(0, 10));
  ajout("Estimations à vérifier : ce document n'est ni une déclaration ni un calcul officiel.");
  ajout();
  ajout("FACTURES");
  ajout("Numéro", "Date", "Échéance", "Client", "N° d'entreprise", "Montant HT", "Taux TVA %", "Statut");
  factures.forEach((f) => ajout(f.id, f.date, f.echeance, f.client, f.numeroEntreprise || "", Number(f.ht) || 0, f.tva ?? 21, f.statut));
  ajout();
  ajout("DÉPENSES");
  ajout("Numéro", "Date", "Commerçant", "Description", "Montant TTC", "TVA", "Justificatif");
  depenses.forEach((d) => ajout(d.id, d.date, d.marchand, d.note || "", Number(d.ttc) || 0, Number(d.tva) || 0, d.justificatif || ""));
  const grilles = chiffres?.analysis?.vat?.grids;
  if (grilles) {
    ajout();
    ajout("GRILLES TVA (période en cours, estimation)");
    ajout("Grille", "Montant");
    Object.entries(grilles).forEach(([g, v]) => ajout(g, v));
  }
  if (chiffres) {
    ajout();
    ajout("PROVISIONS ESTIMÉES");
    ajout("TVA à reverser", chiffres.tva);
    ajout("Cotisations sociales (trimestre)", chiffres.cotis);
    ajout("Impôt sur le revenu (provision)", chiffres.impots);
  }
  return "\uFEFF" + lignes.join("\r\n");
}

function telechargerDossier(donnees) {
  const blob = new Blob([dossierCsv(donnees)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jovatax-dossier-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Cotisations provisoires : payables au plus tard le dernier jour du trimestre civil.
function trimestreEnCours(ref = new Date()) {
  const q = Math.floor(ref.getMonth() / 3) + 1;
  const fin = new Date(Date.UTC(ref.getFullYear(), q * 3, 0));
  return { label: `T${q}`, date: fin.toISOString().slice(0, 10) };
}

function Impots({ chiffres, factures, depenses, docs, onAjoutDoc, onEnvoyer, comptable, rdv, onOuvrirRdv, plan, onOuvrirAbonnement, tableau, conseils, profil, onRepondre, onOpenSimulation }) {
  const { tva, cotis, impots } = chiffres;
  const echeanceTva = chiffres.analysis?.vatDeadline;
  const trimestreCotis = trimestreEnCours();
  const [annee, setAnnee] = useState("Tout");
  const annees = ["Tout", ...Array.from(new Set(docs.map((d) => d.annee))).sort().reverse()];
  const visibles = docs.filter((d) => annee === "Tout" || d.annee === annee);

  const lignes = [
    { titre: `TVA · ${echeanceTva?.quarter || "T3"}`, montant: tva, date: echeanceTva?.due || "2026-10-20", note: "TVA reçue de tes clients moins celle de tes achats" },
    { titre: `Cotisations sociales · ${trimestreCotis.label}`, montant: cotis, date: trimestreCotis.date, note: "Estimation provisoire, à confirmer par ta caisse d'assurances sociales" },
    { titre: "Provision impôts", montant: impots, date: `${new Date().getFullYear() + 1}-06-30`, note: "Estimation à mettre de côté pour ta déclaration de l'an prochain (date indicative)" },
  ];

  return (
    <div>
      <Titre eyebrow="Rien à calculer, juste à payer">Impôts</Titre>

      <PremiumZone
        plan={plan}
        onOuvrirAbonnement={onOuvrirAbonnement}
        titreBouton="Passer en Premium"
        sousTitre="Conseils chiffrés et résumés de ton activité"
        conseils={conseils}
        factures={factures}
        depenses={depenses}
      />

      {tableau && (
        <ConseilsFiscaux
          tableau={tableau}
          conseils={conseils}
          profil={profil}
          plan={plan}
          onRepondre={onRepondre}
          onUpgrade={onOuvrirAbonnement}
          onOpenSimulation={onOpenSimulation}
        />
      )}

      {comptable?.type === "autre" && (
        <Carte className="p-4 mb-5 flex items-center gap-3">
          <div className="rounded-xl p-2 shrink-0" style={{ background: C.paper }}>
            <Mail size={16} style={{ color: C.ink }} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
              {comptable.nom || "Ton comptable"}
            </div>
            <div className="text-xs truncate" style={{ color: C.muted }}>
              {[comptable.email, comptable.telephone].filter(Boolean).join(" · ")}
            </div>
          </div>
        </Carte>
      )}

      {comptable?.type !== "autre" &&
        (rdv ? (
          <Carte className="p-4 mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="rounded-xl p-2 shrink-0" style={{ background: "#E4F1EB" }}>
                {rdv.mode === "visio" ? (
                  <Video size={17} style={{ color: C.mine }} />
                ) : (
                  <Phone size={17} style={{ color: C.mine }} />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
                  Demande de RDV {rdv.mode === "visio" ? "visio" : "téléphonique"} notée
                </div>
                <div className="text-xs truncate" style={{ color: C.muted }}>
                  {jourLong(rdv.date)} à {rdv.heure} · pas de calendrier auto
                </div>
              </div>
            </div>
            <button onClick={onOuvrirRdv} className="text-xs shrink-0 underline underline-offset-2" style={{ color: C.muted }}>
              Modifier
            </button>
          </Carte>
        ) : (
          <Carte className="p-4 mb-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="rounded-xl p-2 shrink-0" style={{ background: C.paper }}>
                <Calendar size={17} style={{ color: C.ink }} />
              </div>
              <div>
                <div className="text-sm font-medium" style={{ color: C.ink }}>
                  Besoin d'aide pour ta déclaration ?
                </div>
                <div className="text-xs" style={{ color: C.muted }}>
                  Prends rendez-vous par téléphone ou en visio, je t'aide à faire le point.
                </div>
              </div>
            </div>
            <button
              onClick={onOuvrirRdv}
              className="nt-action w-full rounded-xl py-2.5 text-sm font-medium"
              style={{ background: C.brand, color: C.onBrand }}
            >
              Choisir un créneau
            </button>
          </Carte>
        ))}

      <div className="space-y-2 mb-6">
        {lignes.map((l) => {
          const j = joursRestants(l.date);
          const urgent = j < 45;
          return (
            <Carte key={l.titre} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium" style={{ color: C.ink }}>
                    {l.titre}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                    {l.note}
                  </div>
                  <div className="flex items-center gap-1.5 mt-2 text-xs" style={{ color: urgent ? C.alert : C.muted }}>
                    <Clock size={13} /> {jourLong(l.date)} · dans {j} jours
                  </div>
                </div>
                <div className="nt-mono text-lg shrink-0" style={{ color: C.ink }}>
                  {eur(l.montant)}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs" style={{ color: C.mine }}>
                <Check size={14} /> À mettre de côté
              </div>
            </Carte>
          );
        })}
      </div>

      {chiffres.analysis?.vat?.grids && <DeclarationTva vat={chiffres.analysis.vat} echeance={echeanceTva} />}

      <div className="flex items-center justify-between mb-3">
        <h2 className="nt-display text-lg" style={{ color: C.ink }}>
          Tes documents
        </h2>
        <button
          onClick={onAjoutDoc}
          className="nt-action rounded-full px-3.5 py-2 text-sm font-medium flex items-center gap-1.5"
          style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
        >
          <Upload size={15} /> Ajouter
        </button>
      </div>

      <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
        {annees.map((a) => (
          <button
            key={a}
            onClick={() => setAnnee(a)}
            aria-pressed={annee === a}
            className="rounded-full px-3 py-1.5 text-sm shrink-0"
            style={{
              background: annee === a ? C.brand : C.surface,
              color: annee === a ? "#fff" : C.muted,
              border: `1px solid ${annee === a ? C.brand : C.line}`,
            }}
          >
            {a}
          </button>
        ))}
      </div>

      <div className="space-y-2 mb-4">
        {visibles.length === 0 ? (
          <Carte className="p-6 text-center">
            <div className="text-sm" style={{ color: C.ink }}>
              Rien pour {annee}.
            </div>
            <div className="text-xs mt-1" style={{ color: C.muted }}>
              Photographie un courrier du SPF Finances, il se range tout seul.
            </div>
          </Carte>
        ) : (
          visibles.map((d) => (
            <Carte key={d.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="rounded-xl p-2 shrink-0" style={{ background: C.paper }}>
                  <FileText size={17} style={{ color: C.ink }} />
                </div>
                <div className="min-w-0">
                  <div className="font-medium truncate" style={{ color: C.ink }}>
                    {d.nom}
                  </div>
                  <div className="text-xs" style={{ color: C.muted }}>
                    {d.annee} · {d.source} · classé le {jour(d.date)}
                  </div>
                </div>
              </div>
              <ChevronRight size={17} className="shrink-0" style={{ color: C.muted }} />
            </Carte>
          ))
        )}
      </div>

      <button
        onClick={onEnvoyer}
        className="nt-action w-full rounded-2xl py-3.5 text-sm font-medium flex items-center justify-center gap-2"
        style={{ background: C.brand, color: C.onBrand }}
      >
        <Download size={15} /> Télécharger le dossier pour mon comptable
      </button>

      <p className="text-xs mt-4 leading-relaxed" style={{ color: C.muted }}>
        {comptable?.type === "autre"
          ? `Le fichier (factures, dépenses, grilles TVA, provisions) est à joindre à ton e-mail à ${comptable.nom || comptable.email}. Ce sont des estimations, à valider avec lui.`
          : "Le fichier reprend tes factures, dépenses, grilles TVA et provisions. Ce sont des estimations prudentes, pas un calcul officiel — ta caisse sociale et ton comptable ont le dernier mot."}
      </p>
    </div>
  );
}

/* ---------------------------- coquille visuelle -------------------------- */

function Coquille({ children }) {
  return (
    <div className="min-h-screen w-full nt-atmosphere">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Instrument+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');
        .nt-root, .nt-root button, .nt-root input, .nt-root textarea, .nt-root select {
          font-family: 'Instrument Sans', 'Avenir Next', 'Segoe UI', sans-serif;
        }
        .nt-root .nt-display {
          font-family: 'Bricolage Grotesque', 'Instrument Sans', sans-serif;
          font-weight: 700;
          letter-spacing: -0.03em;
        }
        .nt-root .nt-mono {
          font-family: 'IBM Plex Mono', ui-monospace, 'SF Mono', monospace;
          font-variant-numeric: tabular-nums;
        }
        .nt-eyebrow { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; font-weight: 600; }
        .nt-couche { transition: none; }
        .nt-action:active { transform: scale(.985); }
        .nt-surligne { position: relative; }
        .nt-surligne::after {
          content:''; position:absolute; left:-6px; right:-6px; bottom:6px; height:14px;
          background:${C.marker}; z-index:0; opacity:.88; border-radius: 2px;
        }
        .nt-surligne > span { position: relative; z-index: 1; }
        .nt-sheet { animation: ntUp .16s ease-out; }
        .nt-toast { animation: ntUp .14s ease-out; }
        .nt-root :focus-visible { outline: 2px solid ${C.brand}; outline-offset: 2px; border-radius: 6px; }
        .nt-root input:focus, .nt-root textarea:focus { outline: 2px solid ${C.brand}; outline-offset: 1px; }
        @media (prefers-reduced-motion: reduce) {
          .nt-couche, .nt-action, .nt-sheet, .nt-toast, .nt-detail { transition: none !important; animation: none !important; }
        }
      `}</style>
      <div className="nt-root">{children}</div>
    </div>
  );
}

/* ----------------------------- logos tiers ----------------------------- */

/* ------------------------- écran : connexion ------------------------- */

/**
 * Champ mot de passe avec bascule afficher / masquer (œil).
 * Par défaut masqué (`type=password`). Accessible (aria-label FR).
 * `name` + autocomplete standards → password manager navigateur / Autofill Android.
 * Avant submit, le type repasse en password pour déclencher l’enregistrement OS.
 */
function PasswordField({
  id,
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  label,
  className = "mb-2.5",
  inputRef,
}) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "Masquer le mot de passe" : "Afficher le mot de passe";
  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="w-full rounded-xl px-4 py-3 pr-12 text-sm"
          style={inputStyle}
          data-form-type="password"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setVisible((v) => !v)}
          aria-label={toggleLabel}
          aria-pressed={visible}
          className="absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
          style={{ color: C.muted }}
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

/** Message générique anti-énumération (même texte si le compte n’existe pas). */
const RECOVERY_EMAIL_GENERIC =
  "Si un compte existe pour cet email, un lien de réinitialisation a été envoyé. Vérifie ta boîte de réception (et les indésirables).";

function Connexion({ onConnecte, onOpenLegal }) {
  const {
    persistence,
    signIn,
    signUp,
    authError,
    clearAuthError,
    passwordRecovery,
    requestPasswordReset,
    updatePassword,
  } = useAuth();
  const [mode, setMode] = useState("connexion"); // connexion | inscription | oubli | nouveau-mdp
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [motDePasseConfirm, setMotDePasseConfirm] = useState("");
  const [chargement, setChargement] = useState(false);
  const [message, setMessage] = useState(null);
  const [consentCgu, setConsentCgu] = useState(false);
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [consentBetaNda, setConsentBetaNda] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  /** Mémoriser l’email seulement — jamais le mot de passe (password manager OS / navigateur). */
  const [rememberEmail, setRememberEmail] = useState(false);
  const passwordInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    void loadRememberedLogin().then((saved) => {
      if (cancelled) return;
      if (saved.email) {
        setEmail(saved.email);
        setRememberEmail(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Retour depuis lien email recovery → formulaire nouveau mot de passe uniquement.
  useEffect(() => {
    if (passwordRecovery) {
      setMode("nouveau-mdp");
      setMessage("Lien de récupération accepté. Choisis un nouveau mot de passe.");
      setMotDePasse("");
      setMotDePasseConfirm("");
      clearAuthError();
    }
  }, [passwordRecovery, clearAuthError]);

  const betaInviteOnSignup = persistence && mode === "inscription" && isBetaInviteRequired();
  const emailValide = /\S+@\S+\.\S+/.test(email);
  const peutValiderConnexion =
    emailValide &&
    motDePasse.length >= 6 &&
    (mode === "connexion" ||
      (mode === "inscription" &&
        nom.trim() &&
        (!persistence || (consentCgu && consentPrivacy && consentBetaNda)) &&
        (!betaInviteOnSignup || inviteCode.trim().length >= 8)));
  const peutValiderOubli = emailValide && persistence;
  const peutValiderNouveauMdp =
    persistence &&
    passwordRecovery &&
    motDePasse.length >= 6 &&
    motDePasse === motDePasseConfirm;

  const peutValider =
    mode === "oubli"
      ? peutValiderOubli
      : mode === "nouveau-mdp"
        ? peutValiderNouveauMdp
        : peutValiderConnexion;

  const valider = async () => {
    if (!peutValider || chargement) return;
    // type=password au submit → navigateur / Autofill Android propose « Enregistrer ».
    if (passwordInputRef.current && passwordInputRef.current.type !== "password") {
      passwordInputRef.current.type = "password";
    }
    setChargement(true);
    setMessage(null);
    clearAuthError();
    try {
      if (!persistence) {
        // Hors-ligne volontaire : pas de session Auth, pas d'user id — jamais présenté comme compte réel.
        setMessage("Mode hors-ligne : aucune session Auth. Les données restent locales et ne seront pas restaurées sur un autre appareil.");
        setTimeout(() => onConnecte({ nom: nom.trim() || email.split("@")[0], offline: true }), 900);
        return;
      }
      if (mode === "oubli") {
        await requestPasswordReset(email);
        // Succès d’envoi API uniquement — pas de preuve d’existence de compte.
        setMessage(RECOVERY_EMAIL_GENERIC);
        return;
      }
      if (mode === "nouveau-mdp") {
        if (!passwordRecovery) {
          setMessage("Ouvre d’abord le lien reçu par email pour pouvoir définir un nouveau mot de passe.");
          return;
        }
        await updatePassword(motDePasse);
        setMessage("Mot de passe mis à jour. Tu peux te connecter.");
        setMotDePasse("");
        setMotDePasseConfirm("");
        setMode("connexion");
        return;
      }
      if (mode === "inscription") {
        const res = await signUp(email, motDePasse, { displayName: nom.trim() });
        const uid = res?.user?.id || res?.session?.user?.id;
        if (uid) {
          await recordSignupConsents(uid);
          await recordBetaNdaConsent(uid);
          if (betaInviteOnSignup && inviteCode.trim() && res?.session) {
            await redeemBetaInvitation(inviteCode, uid);
          }
        }
        setMessage(
          res?.session
            ? "Compte créé. Tu peux te connecter."
            : "Compte créé. Vérifie ton email si la confirmation est activée, puis connecte-toi (code d’invitation à saisir à la première connexion)."
        );
        setMode("connexion");
      } else {
        await signIn(email, motDePasse);
        await saveRememberedLogin({ remember: rememberEmail, email });
      }
    } catch {
      /* authError géré par le provider — ne jamais afficher « mot de passe changé » ici */
    } finally {
      setChargement(false);
    }
  };

  const chargerLabel =
    mode === "oubli" ? "Envoi…" : mode === "nouveau-mdp" ? "Mise à jour…" : "Connexion…";

  return (
    <div className="min-h-screen flex flex-col justify-center px-5 py-12 md:py-16">
      <div className="w-full max-w-md mx-auto nt-enter">
        {/* Brand-first hero — doit rester dominant même sans nav */}
        <header className="mb-10 md:mb-12 text-center md:text-left">
          <h1 className="nt-display text-5xl md:text-6xl leading-none mb-3" style={{ color: C.brand }}>
            Jovatax
          </h1>
          <p className="text-base md:text-lg leading-snug max-w-sm mx-auto md:mx-0" style={{ color: C.l1 }}>
            Ta compta, sans compta.
          </p>
          <p className="text-sm mt-2 max-w-sm mx-auto md:mx-0" style={{ color: C.muted }}>
            Tu vois d&apos;abord ce que tu peux te payer — le reste est déjà réservé.
          </p>
        </header>

        {showInternalAuthHints() && (
          <p className="text-xs leading-relaxed mb-6" role="note" style={{ color: C.muted }}>
            {persistence
              ? "Compte réel Supabase Auth (invite bêta). Session persistée ; pas de compte fictif."
              : "Hors-ligne : aucun compte Auth. Configure VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY pour comptes réels."}
          </p>
        )}

        {chargement ? (
          <div className="py-14 flex flex-col items-center gap-3">
            <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
            <div className="text-sm" style={{ color: C.muted }}>
              {chargerLabel}
            </div>
          </div>
        ) : (
          <>
            {mode !== "oubli" && mode !== "nouveau-mdp" && (
              <div className="flex gap-1 mb-6 rounded-2xl p-1" style={{ background: "rgba(20,22,31,0.05)" }}>
                <button
                  type="button"
                  onClick={() => {
                    setMode("connexion");
                    setMessage(null);
                    clearAuthError();
                  }}
                  aria-pressed={mode === "connexion"}
                  className="flex-1 rounded-xl py-3 text-sm font-medium min-h-[48px]"
                  style={{ background: mode === "connexion" ? C.surface : "transparent", color: C.ink }}
                >
                  Se connecter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("inscription");
                    setMessage(null);
                    clearAuthError();
                  }}
                  aria-pressed={mode === "inscription"}
                  className="flex-1 rounded-xl py-3 text-sm font-medium min-h-[48px]"
                  style={{ background: mode === "inscription" ? C.surface : "transparent", color: C.ink }}
                >
                  Créer un compte
                </button>
              </div>
            )}

            {mode === "oubli" && (
              <div className="mb-6">
                <h2 className="text-lg font-medium mb-2" style={{ color: C.ink }}>
                  Mot de passe oublié
                </h2>
                <p className="text-xs leading-relaxed" style={{ color: C.muted }}>
                  Indique ton email. Si un compte existe, tu recevras un lien pour en choisir un nouveau.
                </p>
              </div>
            )}

            {mode === "nouveau-mdp" && (
              <div className="mb-6">
                <h2 className="text-lg font-medium mb-2" style={{ color: C.ink }}>
                  Nouveau mot de passe
                </h2>
                <p className="text-xs leading-relaxed" style={{ color: C.muted }}>
                  {passwordRecovery
                    ? "Session de récupération active. Le changement n’est confirmé qu’après enregistrement réussi."
                    : "Ouvre le lien reçu par email dans l’app pour activer ce formulaire."}
                </p>
              </div>
            )}

            {persistence && mode !== "oubli" && mode !== "nouveau-mdp" && (
              <p className="text-xs mb-4" style={{ color: C.muted }}>
                Google / Apple : à venir. Utilise email et mot de passe pour l'instant.
              </p>
            )}

            <form
              data-testid="jovatax-auth-form"
              method="post"
              action="#"
              autoComplete="on"
              onSubmit={(e) => {
                e.preventDefault();
                void valider();
              }}
            >
              {mode === "inscription" && (
                <div className="mb-2.5">
                  <label htmlFor="jovatax-auth-nom" className="sr-only">
                    Ton nom
                  </label>
                  <input
                    id="jovatax-auth-nom"
                    name="name"
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    placeholder="Ton nom"
                    autoComplete="name"
                    className="w-full rounded-xl px-4 py-3 text-sm"
                    style={inputStyle}
                  />
                </div>
              )}

              {mode !== "nouveau-mdp" && (
                <div className="mb-2.5">
                  <label htmlFor="jovatax-auth-email" className="sr-only">
                    Email
                  </label>
                  <input
                    id="jovatax-auth-email"
                    name="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full rounded-xl px-4 py-3 text-sm"
                    style={inputStyle}
                    data-form-type="username"
                  />
                </div>
              )}

              {(mode === "connexion" || mode === "inscription") && (
                <PasswordField
                  id="jovatax-auth-password"
                  name="password"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  placeholder="Mot de passe"
                  label="Mot de passe"
                  autoComplete={mode === "connexion" ? "current-password" : "new-password"}
                  inputRef={passwordInputRef}
                />
              )}

              {mode === "nouveau-mdp" && (
                <>
                  <PasswordField
                    id="jovatax-auth-password-new"
                    name="new-password"
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    placeholder="Nouveau mot de passe"
                    label="Nouveau mot de passe"
                    autoComplete="new-password"
                    inputRef={passwordInputRef}
                  />
                  <div className="mb-5">
                    <PasswordField
                      id="jovatax-auth-password-confirm"
                      name="confirm-password"
                      value={motDePasseConfirm}
                      onChange={(e) => setMotDePasseConfirm(e.target.value)}
                      placeholder="Confirmer le mot de passe"
                      label="Confirmer le mot de passe"
                      autoComplete="new-password"
                      className=""
                    />
                    {motDePasseConfirm.length > 0 && motDePasse !== motDePasseConfirm && (
                      <p className="text-xs mt-2" style={{ color: C.alert }} role="alert">
                        Les deux mots de passe ne correspondent pas.
                      </p>
                    )}
                  </div>
                </>
              )}

              {mode === "connexion" && (
                <label
                  className="flex items-start gap-2 text-xs cursor-pointer mb-4"
                  style={{ color: C.l1 }}
                  data-testid="jovatax-remember-email"
                >
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(e) => setRememberEmail(e.target.checked)}
                    className="mt-0.5"
                    autoComplete="off"
                  />
                  <span>
                    {showInternalAuthHints()
                      ? "Se souvenir de mon email sur cet appareil. Le mot de passe est enregistré par Samsung Pass / Google ou le gestionnaire du navigateur — jamais en clair dans l’app."
                      : "Se souvenir de mon email sur cet appareil."}
                  </span>
                </label>
              )}
              {mode === "inscription" && <div className="mb-5" />}

              {mode === "inscription" && (
                <p className="text-xs mb-5 leading-relaxed" style={{ color: C.muted }}>
                  On te demandera juste après si tu es propriétaire d&apos;un bien en location — pas besoin de le préciser ici.
                </p>
              )}

              {betaInviteOnSignup && (
                <div className="mb-4">
                  <label htmlFor="jovatax-auth-invite" className="sr-only">
                    Code d’invitation bêta (obligatoire)
                  </label>
                  <input
                    id="jovatax-auth-invite"
                    name="invite"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Code d’invitation bêta (obligatoire)"
                    className="w-full rounded-xl px-4 py-3 text-sm"
                    style={inputStyle}
                    autoComplete="off"
                  />
                </div>
              )}

              {persistence && mode === "inscription" && (
                <div className="space-y-3 mb-4">
                  <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: C.l1 }}>
                    <input type="checkbox" checked={consentCgu} onChange={(e) => setConsentCgu(e.target.checked)} className="mt-0.5" />
                    <span>
                      J&apos;accepte les{" "}
                      <a href="/legal/conditions-generales-jovatax.md" target="_blank" rel="noreferrer" className="nt-link underline">
                        CGU
                      </a>{" "}
                      v{CGU_VERSION}
                      {testerFacingLegalStatus(CGU_STATUS) ? ` (${testerFacingLegalStatus(CGU_STATUS)}, date projetée ${CGU_EFFECTIVE_DATE})` : ""}.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: C.l1 }}>
                    <input type="checkbox" checked={consentPrivacy} onChange={(e) => setConsentPrivacy(e.target.checked)} className="mt-0.5" />
                    <span>
                      J&apos;accepte la{" "}
                      <a href="/legal/privacy-policy-jovatax.md" target="_blank" rel="noreferrer" className="underline">
                        politique de confidentialité
                      </a>{" "}
                      v{PRIVACY_DOC_VERSION}
                      {testerFacingLegalStatus(CGU_STATUS) ? ` (${testerFacingLegalStatus(CGU_STATUS)})` : ""}.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: C.l1 }}>
                    <input type="checkbox" checked={consentBetaNda} onChange={(e) => setConsentBetaNda(e.target.checked)} className="mt-0.5" />
                    <span>
                      Bêta privée : j&apos;accepte le{" "}
                      <a href="/legal/accord-confidentialite-beta-jovatax.md" target="_blank" rel="noreferrer" className="underline">
                        NDA
                      </a>{" "}
                      v{BETA_NDA_VERSION}
                      {testerFacingLegalStatus(CGU_STATUS) ? ` (${testerFacingLegalStatus(CGU_STATUS)})` : ""}.
                    </span>
                  </label>
                </div>
              )}

              {(authError || message) && (
                <p className="text-xs mb-3" style={{ color: authError ? C.alert : C.muted }} role="alert">
                  {authError ? testerFacingAuthError(authError) : message}
                </p>
              )}

              <button
                type="submit"
                disabled={!peutValider}
                className="nt-action nt-confirm-pulse w-full rounded-2xl py-4 font-medium min-h-[52px] text-base"
                style={{ background: peutValider ? C.brand : C.line, color: peutValider ? "#fff" : C.muted }}
              >
                {mode === "oubli"
                  ? "Envoyer le lien"
                  : mode === "nouveau-mdp"
                    ? "Enregistrer le mot de passe"
                    : mode === "connexion"
                      ? "Se connecter"
                      : "Créer mon compte"}
              </button>

              {persistence && mode === "connexion" && showInternalAuthHints() && (
                <p className="text-[11px] leading-relaxed mt-3" style={{ color: C.muted }} data-testid="jovatax-password-save-tip">
                  Astuce : après une connexion réussie, accepte « Enregistrer le mot de passe » (navigateur PC,
                  Samsung Pass ou Google Password Manager). L’app ne garde que l’email si tu coches « Se souvenir ».
                </p>
              )}

              {persistence && mode === "connexion" && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("oubli");
                    setMessage(null);
                    setMotDePasse("");
                    clearAuthError();
                  }}
                  className="nt-link w-full text-center text-xs mt-4 underline underline-offset-2"
                  style={{ color: C.link }}
                >
                  Mot de passe oublié ?
                </button>
              )}

              {(mode === "oubli" || (mode === "nouveau-mdp" && !passwordRecovery)) && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("connexion");
                    setMessage(null);
                    setMotDePasseConfirm("");
                    clearAuthError();
                  }}
                  className="nt-link w-full text-center text-xs mt-4 underline underline-offset-2"
                  style={{ color: C.link }}
                >
                  Retour à la connexion
                </button>
              )}

              {persistence && onOpenLegal && mode !== "oubli" && mode !== "nouveau-mdp" && (
                <button type="button" onClick={onOpenLegal} className="nt-link w-full text-center text-xs mt-4 underline underline-offset-2" style={{ color: C.link }}>
                  {showLegalValidationChrome() ? "Mentions légales (textes à valider)" : "Mentions légales"}
                </button>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------- écran : choix du profil ------------------------- */

/** Libellé court pour la barre latérale / en-tête (pas de hardcode « indépendant »). */
function ChoixProfil({ onChoisir, onDeconnecter }) {
  const card = {
    background: C.surface,
    color: C.ink,
    border: `1px solid ${C.line}`,
  };
  const options = [
    {
      id: "particulier",
      title: "Particulier",
      body: "Salarié, demandeur d’emploi, pensionné ou sans revenus pro — sans jargon.",
    },
    {
      id: "proprietaire",
      title: "Propriétaire bailleur",
      body: "Biens loués, loyers, précompte — puis fiscalité immobilière.",
    },
    {
      id: "independant",
      title: "Indépendant",
      body: "Facturation, TVA, cotisations et net disponible.",
    },
    {
      id: "multi",
      title: "Mixte",
      body: "Plusieurs situations (ex. salarié + location, ou chômage + accessoire).",
    },
  ];
  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-2xl">
        <div className="mb-8 text-center">
          <div className="nt-display text-2xl md:text-3xl mb-1" style={{ color: C.ink }}>
            jovatax
          </div>
          <div className="text-sm" style={{ color: C.muted }}>
            ta compta, sans compta
          </div>
        </div>
        <Titre eyebrow="Pour commencer">C&apos;est quoi ta situation ?</Titre>
        <p className="text-xs mb-4" style={{ color: C.muted }}>
          Parcours court et repris si tu quittes. Tu pourras affiner ensuite — zéro donnée fictive au départ.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="onboarding-profiles">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onChoisir(o.id)}
              className="nt-action w-full text-left p-5 rounded-2xl min-h-[7rem]"
              style={card}
            >
              <div className="font-medium mb-1">{o.title}</div>
              <div className="text-sm" style={{ color: C.muted }}>
                {o.body}
              </div>
            </button>
          ))}
        </div>
        <p className="text-xs mt-4 text-center" style={{ color: C.muted }}>
          Bêta privée invite-only — moteurs fiscaux réels, pas de simulation déguisée.
        </p>
        {onDeconnecter && (
          <button
            type="button"
            onClick={onDeconnecter}
            className="w-full text-center text-sm mt-6"
            style={{ color: C.muted }}
          >
            Se déconnecter
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------- écran : choix du sous-profil simplifié ---------------- */

function ChoixSousProfil({ onChoisir, onRetour }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-lg">
        <button
          onClick={onRetour}
          className="text-sm mb-6 flex items-center gap-1"
          style={{ color: C.muted }}
        >
          ← Retour
        </button>
        <Titre eyebrow="Une précision">Ta situation ressemble à quoi ?</Titre>
        <div className="space-y-3">
          {Object.entries(PROFILS_SIMPLIFIES).map(([cle, p]) => (
            <button
              key={cle}
              onClick={() => onChoisir(cle)}
              className="nt-action w-full text-left p-5 rounded-2xl flex items-center justify-between gap-3"
              style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            >
              <div>
                <div className="font-medium mb-1">{p.label}</div>
                <div className="text-sm" style={{ color: C.muted }}>
                  {p.sousTitre}
                </div>
              </div>
              <ChevronRight size={18} style={{ color: C.muted, flexShrink: 0 }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* --------------------- écran : qui s'occupe des impôts --------------------- */

/* --------------------- écran : propriétaire ou locataire --------------------- */

function ChoixLogement({ onChoisir, onRetour }) {
  const [statut, setStatut] = useState(null); // "locataire" | "proprietaire"
  const [loue, setLoue] = useState(null); // "oui" | "non"
  const [nombreBiens, setNombreBiens] = useState(1);

  const choisirStatut = (s) => {
    setStatut(s);
    setLoue(null);
  };

  const peutValider = statut === "locataire" || (statut === "proprietaire" && loue !== null);

  const valider = () => {
    if (!peutValider) return;
    onChoisir(statut === "proprietaire" && loue === "oui" ? nombreBiens : 0);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-lg">
        <button type="button" onClick={onRetour} className="text-sm mb-6" style={{ color: C.muted }}>
          ← Retour
        </button>
        <Titre eyebrow="Une précision">Tu es propriétaire ou locataire ?</Titre>
        <div className="space-y-3 mb-5">
          <button
            onClick={() => choisirStatut("locataire")}
            aria-pressed={statut === "locataire"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: statut === "locataire" ? C.brand : C.surface,
              color: statut === "locataire" ? "#fff" : C.ink,
              border: `1px solid ${statut === "locataire" ? C.brand : C.line}`,
            }}
          >
            <div className="font-medium">Locataire</div>
          </button>
          <button
            onClick={() => choisirStatut("proprietaire")}
            aria-pressed={statut === "proprietaire"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: statut === "proprietaire" ? C.brand : C.surface,
              color: statut === "proprietaire" ? "#fff" : C.ink,
              border: `1px solid ${statut === "proprietaire" ? C.brand : C.line}`,
            }}
          >
            <div className="font-medium">Propriétaire</div>
            <div className="text-sm mt-0.5" style={{ color: statut === "proprietaire" ? "rgba(255,255,255,.75)" : C.muted }}>
              De mon logement, d'un investissement, ou les deux
            </div>
          </button>
        </div>

        {statut === "proprietaire" && (
          <div className="mb-5">
            <div className="text-xs mb-2" style={{ color: C.muted }}>
              Est-ce que tu mets un ou plusieurs biens en location ?
            </div>
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setLoue("oui")}
                aria-pressed={loue === "oui"}
                className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                style={{ background: loue === "oui" ? C.brand : C.paper, color: loue === "oui" ? "#fff" : C.ink }}
              >
                Oui
              </button>
              <button
                onClick={() => setLoue("non")}
                aria-pressed={loue === "non"}
                className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                style={{ background: loue === "non" ? C.brand : C.paper, color: loue === "non" ? "#fff" : C.ink }}
              >
                Non
              </button>
            </div>

            {loue === "oui" && (
              <div>
                <div className="text-xs mb-2" style={{ color: C.muted }}>
                  Combien de biens en location ?
                </div>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      onClick={() => setNombreBiens(n)}
                      aria-pressed={nombreBiens === n}
                      className="rounded-full w-9 h-9 text-sm font-medium"
                      style={{
                        background: nombreBiens === n ? C.brand : C.surface,
                        color: nombreBiens === n ? "#fff" : C.ink,
                        border: `1px solid ${nombreBiens === n ? C.brand : C.line}`,
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <button
          onClick={valider}
          disabled={!peutValider}
          className="nt-action w-full rounded-2xl py-3.5 font-medium"
          style={{ background: peutValider ? C.brand : C.line, color: peutValider ? "#fff" : C.muted }}
        >
          Continuer
        </button>
      </div>
    </div>
  );
}

function ChoixRevenusAccessoires({ onChoisir, onRetour }) {
  const [complementPro, setComplementPro] = useState(false);
  const [mobilier, setMobilier] = useState(false);

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-lg">
        <button type="button" onClick={onRetour} className="text-sm mb-6" style={{ color: C.muted }}>
          ← Retour
        </button>
        <Titre eyebrow="Profil progressif">D&apos;autres revenus ?</Titre>
        <p className="text-xs mb-4" style={{ color: C.muted }}>
          Tu peux compléter plus tard. Ces options activent les bons modules sans tout demander d&apos;un coup.
        </p>
        <div className="space-y-3 mb-6">
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={complementPro} onChange={(e) => setComplementPro(e.target.checked)} className="mt-1" />
            <span>Activité indépendante accessoire (complément au salaire ou chômage)</span>
          </label>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={mobilier} onChange={(e) => setMobilier(e.target.checked)} className="mt-1" />
            <span>Revenus mobiliers (dividendes, intérêts significatifs)</span>
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            const secondary = [];
            if (complementPro) secondary.push("independant");
            if (mobilier) secondary.push("mobilier_investissements");
            onChoisir({ complementPro, mobilier }, secondary);
          }}
          className="nt-action w-full rounded-2xl py-3.5 font-medium"
          style={{ background: C.brand, color: C.onBrand }}
        >
          Continuer
        </button>
      </div>
    </div>
  );
}

function ChoixComptable({ onChoisir, onRetour }) {
  const [type, setType] = useState("moi");
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [email, setEmail] = useState("");

  const emailValide = /\S+@\S+\.\S+/.test(email);
  const peutValider = type === "moi" || (telephone.trim() && emailValide);

  const valider = () => {
    if (type === "moi") onChoisir({ type: "moi" });
    else onChoisir({ type: "autre", nom: nom.trim(), telephone: telephone.trim(), email: email.trim() });
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-lg">
        <button type="button" onClick={onRetour} className="text-sm mb-6" style={{ color: C.muted }}>
          ← Retour
        </button>
        <Titre eyebrow="Dernière étape">Qui s&apos;occupe de tes impôts ?</Titre>
        <div className="space-y-3 mb-5">
          <button
            onClick={() => setType("moi")}
            aria-pressed={type === "moi"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: type === "moi" ? C.brand : C.surface,
              color: type === "moi" ? "#fff" : C.ink,
              border: `1px solid ${type === "moi" ? C.brand : C.line}`,
            }}
          >
            <div className="font-medium mb-1">Je n'ai pas d'autre comptable</div>
            <div className="text-sm" style={{ color: type === "moi" ? "rgba(255,255,255,.75)" : C.muted }}>
              Mon dossier est géré directement dans l'application.
            </div>
          </button>
          <button
            onClick={() => setType("autre")}
            aria-pressed={type === "autre"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: type === "autre" ? C.brand : C.surface,
              color: type === "autre" ? "#fff" : C.ink,
              border: `1px solid ${type === "autre" ? C.brand : C.line}`,
            }}
          >
            <div className="font-medium mb-1">J'ai déjà mon comptable</div>
            <div className="text-sm" style={{ color: type === "autre" ? "rgba(255,255,255,.75)" : C.muted }}>
              Mes documents lui sont envoyés directement, pas à moi.
            </div>
          </button>
        </div>

        {type === "autre" && (
          <div className="space-y-3 mb-5">
            <input
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Nom du comptable (optionnel)"
              className="w-full rounded-xl px-4 py-3 text-sm"
              style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            />
            <input
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
              placeholder="Téléphone"
              type="tel"
              inputMode="tel"
              className="w-full rounded-xl px-4 py-3 text-sm"
              style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            />
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              type="email"
              inputMode="email"
              className="w-full rounded-xl px-4 py-3 text-sm"
              style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            />
          </div>
        )}

        <button
          onClick={valider}
          disabled={!peutValider}
          className="nt-action w-full rounded-2xl py-3.5 font-medium"
          style={{ background: peutValider ? C.brand : C.line, color: peutValider ? "#fff" : C.muted }}
        >
          Continuer
        </button>
      </div>
    </div>
  );
}

/* ---------------------------- écran : profil indépendant ------------------- */

function Independant({
  onChangerProfil,
  onDeconnecter,
  comptable,
  prenom,
  nombreBiens = 0,
  persistence = false,
  userId = null,
  userEmail = null,
  workspaceBoot = null,
  cashStartOverride = null,
  onboardingTax = null,
  onCompanyIdentitySave = null,
  betaIsAdmin = false,
  activeAccountantGrants = 0,
  onOpenThemeSettings = null,
  themeLabelText = null,
}) {
  const prenomAffiche = prenom || "Toi";
  const [onglet, setOnglet] = useState("accueil");
  const [sheetPlus, setSheetPlus] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [plan, setPlan] = useState(workspaceBoot?.plan || "essentiel");
  const [planSource, setPlanSource] = useState(workspaceBoot?.planSource || "default");
  const [serverPlan, setServerPlan] = useState(null);
  const [billingChoice, setBillingChoice] = useState(() =>
    reconcileChoiceWithActive(
      workspaceBoot?.billingChoice || readBillingChoice(workspaceBoot?.preferences),
      workspaceBoot?.plan || "essentiel",
      null
    )
  );
  const [subscriptionStatus, setSubscriptionStatus] = useState(null);
  const planEffectif = persistence
    ? effectivePlanWithServer(
        { plan, plan_source: planSource, subscription_status: subscriptionStatus },
        serverPlan
      )
    : normalizePlan(billingChoice.chosenPlan);
  const cabinetRoles = resolveCabinetRoles({
    authenticated: true,
    betaRole: betaIsAdmin ? "admin" : "tester",
    activeAccountantGrants,
    ownsClientDossier: true,
  });
  const billingUi = billingStatusCopy({
    activePlan: planEffectif,
    choice: billingChoice,
    persistence,
    mollieReady: persistence && isMollieConfigured(),
    planSource: serverPlan?.source || planSource,
  });
  const [sheetPlans, setSheetPlans] = useState(false);

  const persistBillingChoice = async (nextChoice) => {
    const normalized = buildBillingChoice(nextChoice);
    setBillingChoice(normalized);
    if (!persistence || !userId) return;
    const prev =
      workspaceBoot?.preferences && typeof workspaceBoot.preferences === "object"
        ? workspaceBoot.preferences
        : {};
    try {
      await upsertProfile(userId, { preferences: { ...prev, billing: normalized } });
    } catch (err) {
      setToast(err?.message || "Impossible d'enregistrer le choix d'abonnement");
    }
  };

  useEffect(() => {
    if (!persistence || !userId) return;
    let cancelled = false;
    Promise.all([fetchEffectivePlanServer(userId), fetchLatestBillingState(userId)])
      .then(([sp, billing]) => {
        if (cancelled) return;
        setServerPlan(sp);
        setSubscriptionStatus(billing.subscriptionStatus || sp?.subscription_status || null);
        if (sp?.server && sp.plan) {
          setPlan(normalizePlan(sp.plan));
          setPlanSource(sp.source || "default");
        }
        setBillingChoice((prev) => {
          const base = prev?.chosenPlan ? prev : readBillingChoice(workspaceBoot?.preferences);
          const withPay =
            billing.lastPaymentStatus || billing.lastPaymentId
              ? {
                  ...base,
                  lastPaymentId: billing.lastPaymentId || base.lastPaymentId,
                  lastPaymentStatus: billing.lastPaymentStatus || base.lastPaymentStatus,
                  choiceStatus:
                    billing.lastPaymentStatus === "paid"
                      ? base.choiceStatus
                      : ["failed", "canceled", "expired"].includes(String(billing.lastPaymentStatus))
                        ? /** @type {any} */ (billing.lastPaymentStatus === "canceled" ? "canceled" : billing.lastPaymentStatus)
                        : billing.lastPaymentStatus === "open" || billing.lastPaymentStatus === "pending"
                          ? "checkout_pending"
                          : base.choiceStatus,
                }
              : base;
          const reconciled = reconcileChoiceWithActive(
            withPay,
            sp?.server ? sp.plan : plan,
            billing.subscriptionStatus || sp?.subscription_status,
            { planSource: sp?.source || planSource }
          );
          if (
            persistence &&
            userId &&
            (reconciled.choiceStatus !== base.choiceStatus ||
              reconciled.chosenPlan !== base.chosenPlan ||
              reconciled.lastPaymentStatus !== base.lastPaymentStatus)
          ) {
            const prefs =
              workspaceBoot?.preferences && typeof workspaceBoot.preferences === "object"
                ? workspaceBoot.preferences
                : {};
            void upsertProfile(userId, { preferences: { ...prefs, billing: reconciled } });
          }
          return reconciled;
        });
      })
      .catch(() => {
        if (!cancelled) setServerPlan(null);
      });
    return () => {
      cancelled = true;
    };
  }, [persistence, userId]);
  const demoInit = !!(workspaceBoot?.demoSamples && workspaceBoot?.invoices?.length);
  const [factures, setFactures] = useState(
    () => (demoInit ? workspaceBoot.invoices : workspaceBoot?.invoices ?? [])
  );
  const [depenses, setDepenses] = useState(
    () => (demoInit ? workspaceBoot.expenses : workspaceBoot?.expenses ?? [])
  );
  const [docs, setDocs] = useState(
    () => (demoInit ? workspaceBoot.documents : workspaceBoot?.documents ?? [])
  );
  const [donneesExemple, setDonneesExemple] = useState(() => demoInit);
  const [cashStart, setCashStart] = useState(
    () => (cashStartOverride != null ? cashStartOverride : Number(workspaceBoot?.cashStart ?? 0))
  );
  const [biens, setBiens] = useState(() => biensFromPreferences(workspaceBoot?.preferences));
  const dirtyIdsRef = useRef(new Set());
  /** Per-id dirty generation — scoped clear must not drop re-dirtied / other-collection IDs. */
  const dirtyGenerationsRef = useRef(new Map());
  const viderExemples = () => {
    if (persistence && userId && !confirmDemoClear()) return;
    setFactures([]);
    setDepenses([]);
    setDocs([]);
    setDonneesExemple(false);
    setToast("Exemples effacés : ajoute ta première facture ou dépense.");
    if (persistence && userId) {
      void upsertProfile(userId, { demoSamples: false, cashStart });
      const clearOpts = demoClearSyncOpts({ onPhase: reportEntityPhase });
      void syncInvoices(userId, [], clearOpts);
      void syncExpenses(userId, [], clearOpts);
      void syncDocuments(userId, [], clearOpts);
    }
  };
  const chargerExemples = () => {
    setFactures(tagDemoDataset(FACTURES_INIT));
    setDepenses(tagDemoDataset(DEPENSES_INIT));
    setDocs(tagDemoDataset(DOCS_INIT));
    setDonneesExemple(true);
    setCashStart(CASH_DEPART);
    setToast("Données d'exemple chargées — elles ne remplacent pas un dossier réel.");
    if (persistence && userId) {
      void upsertProfile(userId, { demoSamples: true, cashStart: CASH_DEPART });
      // Upsert-only: never soft-archive remote real rows absent from the demo set.
      const opts = demoLoadSyncOpts({ onPhase: reportEntityPhase });
      void syncInvoices(userId, tagDemoDataset(FACTURES_INIT), opts);
      void syncExpenses(userId, tagDemoDataset(DEPENSES_INIT), opts);
      void syncDocuments(userId, tagDemoDataset(DOCS_INIT), opts);
    }
  };
  const [toast, setToast] = useState(null);
  const [comptablePortal, setComptablePortal] = useState(false);

  useEffect(() => {
    if (!persistence || !userId) return;
    userHasComptablePortal(userId).then(setComptablePortal);
  }, [persistence, userId]);

  // P4 — overdue from echeance dates (once on mount / when invoice list identity changes size)
  useEffect(() => {
    setFactures((prev) => {
      const { factures: next, changed } = applyOverdueFromDates(prev);
      if (!changed.length) return prev;
      return next;
    });
    // run once when Independance workspace boots
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistence, userId]);

  const [sheetFacture, setSheetFacture] = useState(false);
  /** @type {["facture"|"devis", Function]} */
  const [sheetDocMode, setSheetDocMode] = useState("facture");
  const [sheetAcceptDevis, setSheetAcceptDevis] = useState(false);
  const [quoteToAccept, setQuoteToAccept] = useState(/** @type {any} */ (null));
  const [acceptSignerName, setAcceptSignerName] = useState("");
  const [acceptSignatureDataUrl, setAcceptSignatureDataUrl] = useState(/** @type {string | null} */ (null));
  const [acceptBusy, setAcceptBusy] = useState(false);
  const ouvrirSheetFacture = (mode = "facture") => {
    setSheetDocMode(mode === "devis" ? "devis" : "facture");
    setSheetFacture(true);
  };
  const [client, setClient] = useState("");
  const [objet, setObjet] = useState("");
  const [montant, setMontant] = useState("");
  const [clientType, setClientType] = useState(null); // "pro" | "particulier"
  const [numeroEntreprise, setNumeroEntreprise] = useState("");
  const [tauxTva, setTauxTva] = useState(21); // 6 | 12 | 21 — taux belges réels

  const champPhoto = useRef(null);
  const champPdf = useRef(null);
  /** @type {React.MutableRefObject<'expense'|'document'>} */
  const capturePurposeRef = useRef("expense");
  const [sheetManuel, setSheetManuel] = useState(false);
  const [mPhoto, setMPhoto] = useState(null);
  const [mNote, setMNote] = useState("");
  const [mMarchand, setMMarchand] = useState("");
  const [mMontant, setMMontant] = useState("");
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mInvoiceNumber, setMInvoiceNumber] = useState("");
  const [mVatNumber, setMVatNumber] = useState("");
  const [mDueDate, setMDueDate] = useState("");
  const [mTauxTva, setMTauxTva] = useState(21); // 0 | 6 | 12 | 21 — taux choisi pour la dépense manuelle
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);
  const [ocrError, setOcrError] = useState(null);
  const [ocrConfirmOverride, setOcrConfirmOverride] = useState(false);
  /** Clés métier des brouillons acceptés en session (G10) — pas SQL. */
  const [draftPostedKeys, setDraftPostedKeys] = useState(() => []);
  const [profilFiscal, setProfilFiscal] = useState(() => {
    const base = workspaceBoot?.fiscalProfile
      ? fiscalProfileFromStorage(workspaceBoot.fiscalProfile, "independant")
      : profileFromOnboarding({ profil: "independant" });
    return seedIdentityFromEntity(base, onboardingTax?.entityIdentity, {
      legalStructure: onboardingTax?.legalStructure ?? null,
    });
  });
  const [sheetSimulation, setSheetSimulation] = useState(false);
  const taxState = useMemo(
    () => buildTaxProfileState(onboardingTax || { profilType: "independant" }, profilFiscal),
    [onboardingTax, profilFiscal]
  );
  const showCompanySettings = shouldShowCompanySettings(taxState);

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    const snapshot = markCollectionDirty(dirtyIdsRef.current, dirtyGenerationsRef.current, factures);
    void syncInvoices(userId, factures, { onPhase: reportEntityPhase }).then((r) => {
      if (r?.confirmed) clearConfirmedDirtyIds(dirtyIdsRef.current, dirtyGenerationsRef.current, snapshot);
    });
  }, [factures, persistence, userId]);

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    const snapshot = markCollectionDirty(dirtyIdsRef.current, dirtyGenerationsRef.current, depenses);
    void syncExpenses(userId, depenses, { onPhase: reportEntityPhase }).then((r) => {
      if (r?.confirmed) clearConfirmedDirtyIds(dirtyIdsRef.current, dirtyGenerationsRef.current, snapshot);
    });
  }, [depenses, persistence, userId]);

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    const snapshot = markCollectionDirty(dirtyIdsRef.current, dirtyGenerationsRef.current, docs);
    void syncDocuments(userId, docs, { onPhase: reportEntityPhase }).then((r) => {
      if (r?.confirmed) clearConfirmedDirtyIds(dirtyIdsRef.current, dirtyGenerationsRef.current, snapshot);
    });
  }, [docs, persistence, userId]);

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    // Ne jamais sync plan/planSource depuis le client (webhook Mollie / admin = source de vérité).
    reportEntityPhase("saving");
    void upsertProfile(userId, {
      fiscalProfile: profilFiscal,
      cashStart,
      demoSamples: donneesExemple,
      comptable,
    })
      .then(() => reportEntityPhase("saved", { confirmed: true, table: "jovatax_profiles" }))
      .catch((err) => reportEntityPhase("error", { message: err?.message }));
  }, [profilFiscal, cashStart, donneesExemple, comptable, persistence, userId]);

  const creneaux = useMemo(() => genererCreneaux(), []);
  const groupesRdv = useMemo(() => {
    const map = new Map();
    creneaux.forEach((c) => {
      if (!map.has(c.date)) map.set(c.date, []);
      map.get(c.date).push(c);
    });
    return Array.from(map.entries());
  }, [creneaux]);
  const [sheetRdv, setSheetRdv] = useState(false);
  const [modeRdv, setModeRdv] = useState("telephone");
  const [creneauChoisi, setCreneauChoisi] = useState(null);
  const [rdv, setRdv] = useState(() => workspaceBoot?.pendingAppointment || null);
  const [clientsList, setClientsList] = useState(
    () => (Array.isArray(workspaceBoot?.clients) ? workspaceBoot.clients : [])
  );

  useWorkspaceRealtime({
    userId,
    enabled: !!persistence && !!userId,
    dirtyIdsRef,
    setFactures,
    setDepenses,
    setDocs,
    onProfile: (row) => {
      if (!row) return;
      const prefs = row.preferences && typeof row.preferences === "object" ? row.preferences : {};
      if (Array.isArray(prefs.clients)) setClientsList(prefs.clients);
      if (Object.prototype.hasOwnProperty.call(prefs, "pendingAppointment")) {
        setRdv(prefs.pendingAppointment || null);
      }
    },
  });

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    // Minimal patch only — never re-spread stale workspaceBoot.preferences
    // (would overwrite newer pendingAppointment / What’s New / billing).
    reportEntityPhase("saving");
    void upsertProfile(userId, {
      preferences: buildBiensClientsPrefsPatch({ biens, clients: clientsList }),
    })
      .then(() => reportEntityPhase("saved", { confirmed: true, table: "prefs" }))
      .catch((err) => reportEntityPhase("error", { message: err?.message }));
  }, [biens, clientsList, persistence, userId]);

  const ouvrirRdv = () => {
    setModeRdv(rdv?.mode || "telephone");
    setCreneauChoisi(rdv ? creneaux.find((c) => c.id === rdv.id) || null : null);
    setSheetRdv(true);
  };

  const confirmerRdv = () => {
    if (!creneauChoisi) return;
    const next = { ...creneauChoisi, mode: modeRdv, notedAt: new Date().toISOString() };
    setRdv(next);
    setSheetRdv(false);
    setToast(
      `Créneau noté : ${jourLong(creneauChoisi.date)} à ${creneauChoisi.heure}. Pas de réservation calendrier automatique — confirme avec ton comptable.`
    );
    if (persistence && userId) {
      void upsertProfile(userId, { preferences: buildPendingAppointmentPrefsPatch(next) });
    }
  };

  const annulerRdv = () => {
    setRdv(null);
    setSheetRdv(false);
    setToast("Demande de RDV annulée (pas de calendrier externe)");
    if (persistence && userId) {
      void upsertProfile(userId, { preferences: buildPendingAppointmentPrefsPatch(null) });
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const facturesCa = useMemo(() => onlyRevenueInvoices(factures), [factures]);
  const tableau = useMemo(
    () => computeDashboard({ factures: facturesCa, depenses, cashStart, profile: profilFiscal }),
    [facturesCa, depenses, profilFiscal, cashStart]
  );
  const chiffres = tableau.result;
  const alertes = useMemo(
    () => buildJovataxAlerts({ dashboardRun: tableau, factures: facturesCa, depenses }),
    [tableau, facturesCa, depenses]
  );
  const conseils = useMemo(() => {
    const raw = advise({ dashboard: tableau, factures: facturesCa, depenses, profile: profilFiscal, plan: planEffectif });
    return {
      ...raw,
      result: {
        ...raw.result,
        items: dedupeAdvisorWithAlerts(raw.result.items || [], alertes),
      },
    };
  }, [tableau, facturesCa, depenses, profilFiscal, planEffectif, alertes]);
  const tachesAccueil = useMemo(
    () =>
      buildUnifiedTasks({
        alertes,
        factures,
        depenses,
        advisorItems: conseils?.result?.items,
      }),
    [alertes, factures, depenses, conseils]
  );
  const netBloc = useMemo(
    () => computeNetDisponible(tableau, { selfEmployedModule: taxState.modules.selfEmployedTax }),
    [tableau, taxState.modules.selfEmployedTax]
  );

  const montantNum = parseFloat(String(montant).replace(",", ".")) || 0;
  const miseDeCote = analyzeInvoice({ ht: montantNum, tauxTva }, { marginalBurden: chiffres.analysis.marginalBurden }).result;
  const mMontantNum = parseFloat(String(mMontant).replace(",", ".")) || 0;
  const mTvaMontant = mTauxTva > 0 ? mMontantNum - mMontantNum / (1 + mTauxTva / 100) : 0;
  const mCategorie = `${mNote} ${mMarchand}`;
  const tvaManuel = mMontantNum > 0 ? expenseVat({ ttc: mMontantNum, tva: mTvaMontant, categorie: mCategorie }).result.deductible : 0;
  const controleManuel =
    mMarchand && mMontantNum > 0
      ? checkExpenseFull(
          {
            marchand: mMarchand,
            note: mNote,
            ttc: mMontantNum,
            tva: mTvaMontant,
            date: mDate || new Date().toISOString().slice(0, 10),
            invoiceNumber: mInvoiceNumber || undefined,
            numeroEntreprise: mVatNumber || undefined,
          },
          { existing: depenses, marginalRate: chiffres.analysis?.marginalBurden, profile: profilFiscal }
        ).result
      : null;
  const ocrDuplicate = findExpenseDuplicate(
    {
      invoiceNumber: mInvoiceNumber,
      marchand: mMarchand,
      date: mDate,
      ttc: mMontantNum,
    },
    depenses
  );
  const ocrNeedsConfirm = Boolean(ocrResult?.needsUserConfirmation || ocrResult?.ambiguous || ocrDuplicate.isDuplicate);
  const peutConfirmerDepense =
    !!mMarchand &&
    mMontantNum > 0 &&
    !ocrBusy &&
    (!ocrNeedsConfirm || ocrConfirmOverride || !ocrResult);

  const mHt =
    ocrResult?.fields?.ht != null
      ? Number(ocrResult.fields.ht)
      : mMontantNum > 0
        ? mMontantNum - mTvaMontant
        : null;

  /** P0 — proposition d'écriture DRAFT (in-process) dès que les champs permettent un TTC. */
  const expenseDraft = useMemo(() => {
    if (!(mMontantNum > 0) || ocrBusy) return null;
    return runExpenseDraft({
      confirmed: {
        marchand: mMarchand,
        note: mNote.trim() || (mPhoto ? "Ticket / facture importé" : "Encodé à la main"),
        date: mDate,
        ttc: mMontantNum,
        ht: mHt,
        tva: mTvaMontant,
        tauxTva: mTauxTva,
        invoiceNumber: mInvoiceNumber || null,
        vatNumber: mVatNumber || null,
        hasInvoice: true,
        usagePro: 1,
      },
      documentId: null,
      ocrConfidence: ocrResult?.confidence ?? null,
      ocrAmbiguous: Boolean(ocrResult?.ambiguous),
      existingExpenses: depenses,
      postedKeys: draftPostedKeys,
      marginalRate: chiffres.analysis?.marginalBurden,
      profile: profilFiscal,
    });
  }, [
    mMontantNum,
    ocrBusy,
    mMarchand,
    mNote,
    mPhoto,
    mDate,
    mHt,
    mTvaMontant,
    mTauxTva,
    mInvoiceNumber,
    mVatNumber,
    ocrResult,
    depenses,
    draftPostedKeys,
    chiffres.analysis?.marginalBurden,
    profilFiscal,
  ]);

  const peutAccepterBrouillon =
    peutConfirmerDepense &&
    expenseDraft?.accept?.ok === true &&
    expenseDraft?.result?.status === "DRAFT" &&
    expenseDraft?.result?.postingId == null &&
    expenseDraft?.result?.ledgerPersisted === false &&
    assertDraftUiBound(expenseDraft.result, {
      engineRunId: expenseDraft.result.engineRunId,
      lines: expenseDraft.result.lines,
      boundAmounts: expenseDraft.result.boundAmounts,
    }).ok;

  const controleFacture =
    client && montantNum > 0 && clientType
      ? checkInvoice({ clientType, numeroEntreprise, tauxTva, ht: montantNum }).result
      : null;

  const facturesCetteSemaine = useMemo(() => {
    const ilYA7Jours = new Date();
    ilYA7Jours.setDate(ilYA7Jours.getDate() - 7);
    return onlyRevenueInvoices(factures).filter((f) => new Date(f.date) >= ilYA7Jours).length;
  }, [factures]);
  const limitePeppol = !isPremiumLike(planEffectif);
  const limiteFacturesAtteinte =
    facturesCetteSemaine >= (PLANS[planEffectif] || PLANS.essentiel).facturesParSemaine;
  const peppolSeller = useMemo(
    () =>
      normalizePeppolSeller(
        resolveSellerOverlay(profilFiscal, taxState.entityIdentity, prenomAffiche),
        profilFiscal
      ),
    [prenomAffiche, profilFiscal, taxState.entityIdentity]
  );

  const peppolFacturePreview = useMemo(() => {
    if (clientType !== "pro" || montantNum <= 0 || limitePeppol || !client) return null;
    return preparePeppolOutbound({
      invoice: {
        id: "preview",
        client,
        objet,
        ht: montantNum,
        tva: tauxTva,
        numeroEntreprise: numeroEntreprise.trim(),
        statut: "en attente",
      },
      seller: peppolSeller,
      profile: profilFiscal,
    });
  }, [clientType, montantNum, limitePeppol, client, numeroEntreprise, tauxTva, objet, peppolSeller, profilFiscal]);

  const envoyerFacturePeppol = async (facture) => {
    setToast(null);
    const tx = await transmitPeppolInvoice({
      invoice: facture,
      seller: peppolSeller,
      profile: profilFiscal,
    });
    if (tx.outcome !== "SUBMITTED") {
      setToast(tx.actionRequired || tx.reason || "Peppol : envoi non effectué.");
      return;
    }
    setFactures((prev) =>
      prev.map((f) =>
        f.id === facture.id
          ? {
              ...f,
              peppolStatus: tx.peppolStatus,
              peppolApMessageId: tx.apMessageId,
              peppolTransmissionId: tx.transmissionId,
              peppolBlockedReason: null,
            }
          : f
      )
    );
    setToast(`Peppol : transmis avec apMessageId ${tx.apMessageId}. Pas « livré » tant qu'aucun accusé final. Jamais « envoyée » sans cet ID.`);
  };

  const resetOcrFormExtras = () => {
    setOcrResult(null);
    setOcrError(null);
    setOcrBusy(false);
    setOcrConfirmOverride(false);
    setMDate(new Date().toISOString().slice(0, 10));
    setMInvoiceNumber("");
    setMVatNumber("");
    setMDueDate("");
  };

  const appliquerOcrDraft = (analysis) => {
    const d = analysis?.draft || {};
    if (d.marchand) setMMarchand(d.marchand);
    if (d.note) setMNote(d.note);
    if (d.ttc != null) setMMontant(String(d.ttc).replace(".", ","));
    if (d.tauxTva != null) setMTauxTva(d.tauxTva);
    if (d.date) setMDate(d.date);
    if (d.dueDate) setMDueDate(d.dueDate);
    if (d.invoiceNumber) setMInvoiceNumber(d.invoiceNumber);
    if (d.vatNumber) setMVatNumber(d.vatNumber);
    setOcrConfirmOverride(false);
  };

  const lancerOcrSurFichier = async (fichier) => {
    setOcrBusy(true);
    setOcrError(null);
    setOcrResult(null);
    try {
      const analysis = await analyzeDocumentFile(fichier, {
        mimeType: fichier.type,
        fileName: fichier.name,
        existingExpenses: depenses,
        marginalRate: chiffres.analysis?.marginalBurden,
        profile: profilFiscal,
      });
      setOcrResult(analysis);
      appliquerOcrDraft(analysis);
      if (!analysis.ok) {
        setOcrError(analysis.warnings?.[0] || "Aucun texte extrait — encode les champs à la main.");
      }
    } catch (err) {
      setOcrError(err?.message || "Échec OCR — saisie manuelle possible.");
      setOcrResult(null);
    } finally {
      setOcrBusy(false);
    }
  };

  const appliquerFichierCapture = (fichier, purpose = "expense") => {
    setMPhoto((ancienne) => {
      if (ancienne?.url) URL.revokeObjectURL(ancienne.url);
      const isPdf = fichier.type === "application/pdf" || /\.pdf$/i.test(fichier.name);
      return {
        url: isPdf ? null : URL.createObjectURL(fichier),
        nom: fichier.name,
        file: fichier,
        isPdf,
        purpose,
      };
    });
    if (purpose === "document") {
      resetOcrFormExtras();
      setSheetManuel(true);
      return;
    }
    setSheetManuel(true);
    void lancerOcrSurFichier(fichier);
  };

  const ouvrirScan = async () => {
    capturePurposeRef.current = "expense";
    try {
      const native = await capturePhotoNative();
      if (native) {
        appliquerFichierCapture(native, "expense");
        return;
      }
      triggerFileInput(champPhoto.current);
    } catch (err) {
      setToast(describeCaptureError(err));
    }
  };

  const ouvrirImport = (purpose = "expense") => {
    capturePurposeRef.current = purpose;
    try {
      triggerFileInput(champPdf.current);
    } catch (err) {
      setToast(describeCaptureError(err));
    }
  };

  const photoChoisie = (e) => {
    try {
      const fichier = fileFromInputEvent(e);
      appliquerFichierCapture(fichier, capturePurposeRef.current || "expense");
    } catch (err) {
      setToast(describeCaptureError(err));
    }
  };

  const fermerManuel = () => {
    setSheetManuel(false);
    setMPhoto((ancienne) => {
      if (ancienne?.url) URL.revokeObjectURL(ancienne.url);
      return null;
    });
    resetOcrFormExtras();
  };

  const peutEnvoyerFacture =
    !!client &&
    montantNum > 0 &&
    !!clientType &&
    (clientType !== "pro" || numeroEntrepriseValide(numeroEntreprise)) &&
    (sheetDocMode === "devis" ||
      ((clientType !== "pro" || !limitePeppol) && !limiteFacturesAtteinte));

  const selectionnerClient = (c) => {
    setClient(c.nom);
    setClientType(c.type);
    setNumeroEntreprise(c.numeroEntreprise || "");
  };

  const persisterClientSiNouveau = (estPro) => {
    if (client && !clientsList.some((c) => c.nom === client)) {
      const nextClients = [
        { nom: client, type: clientType, numeroEntreprise: estPro ? numeroEntreprise.trim() : undefined },
        ...clientsList,
      ].slice(0, 40);
      setClientsList(nextClients);
      if (persistence && userId) {
        void upsertProfile(userId, { preferences: { clients: nextClients } });
      }
    }
  };

  const resetSheetFactureChamps = () => {
    setClient("");
    setObjet("");
    setMontant("");
    setClientType(null);
    setNumeroEntreprise("");
    setTauxTva(21);
  };

  const finaliserFacture = () => {
    const num = prochainId(factures, "F");
    const aujourdhui = new Date();
    const echeance = new Date(aujourdhui.getTime() + 30 * 86400000);
    const estPro = clientType === "pro";
    const draft = {
      id: num,
      docKind: "invoice",
      client,
      objet: objet.trim(),
      date: aujourdhui.toISOString().slice(0, 10),
      echeance: echeance.toISOString().slice(0, 10),
      ht: montantNum,
      tva: tauxTva,
      statut: "en attente",
      peppol: estPro,
      numeroEntreprise: estPro ? numeroEntreprise.trim() : null,
      source: DOCUMENT_SOURCE.MANUAL,
      dataset: "user",
    };
    if (estPro) {
      const pep = preparePeppolOutbound({
        invoice: draft,
        seller: peppolSeller,
        profile: profilFiscal,
      });
      draft.peppolStatus = pep.peppolStatus;
      draft.peppolBlockedReason = pep.reason;
    }
    setFactures([draft, ...factures]);
    persisterClientSiNouveau(estPro);
    setSheetFacture(false);
    setToast(
      estPro
        ? `Facture ${num} créée. Peppol : ${draft.peppolStatus} — ${PEPPOL_BETA_STATUS} (pas d'envoi réseau tant que le sandbox vendeur Billit n'est pas prêt).`
        : `Facture ${num} créée pour ${client}.`
    );
    resetSheetFactureChamps();
  };

  /** Module A P0 — devis réel (persisté), jamais « envoyé ». */
  const finaliserDevis = () => {
    const gate = gateQuoteAction({
      plan: planEffectif,
      roles: cabinetRoles,
      userId,
      action: "create",
    });
    if (!gate.ok) {
      setToast(gate.message || "Devis indisponible sur ce plan.");
      return;
    }
    const num = prochainId(factures, "Q");
    const estPro = clientType === "pro";
    const created = createQuoteDraft({
      id: num,
      client,
      objet: objet.trim(),
      ht: montantNum,
      tva: tauxTva,
      clientType,
      numeroEntreprise: estPro ? numeroEntreprise.trim() : null,
      source: DOCUMENT_SOURCE.MANUAL,
    });
    if (!created.ok) {
      setToast(created.message || "Devis refusé.");
      return;
    }
    const owned = { ...created.quote, ownerUserId: userId || null };
    setFactures([owned, ...factures]);
    persisterClientSiNouveau(estPro);
    setSheetFacture(false);
    setToast(`Devis ${num} enregistré (pas une facture — hors CA jusqu'à conversion).`);
    resetSheetFactureChamps();
  };

  const ouvrirAcceptationDevis = (quote) => {
    const gate = gateQuoteAction({
      plan: planEffectif,
      roles: cabinetRoles,
      userId,
      quote,
      action: "accept",
    });
    if (!gate.ok) {
      setToast(gate.message || "Acceptation indisponible.");
      return;
    }
    setQuoteToAccept(quote);
    setAcceptSignerName((prenomAffiche && prenomAffiche !== "Toi" ? prenomAffiche : "") || "");
    setAcceptSignatureDataUrl(null);
    setSheetAcceptDevis(true);
  };

  const confirmerAcceptationDevis = async () => {
    if (!quoteToAccept || acceptBusy) return;
    setAcceptBusy(true);
    try {
      const gate = gateQuoteAction({
        plan: planEffectif,
        roles: cabinetRoles,
        userId,
        quote: quoteToAccept,
        action: "accept",
      });
      if (!gate.ok) {
        setToast(gate.message || "Acceptation refusée.");
        return;
      }
      const company = {
        name: peppolSeller?.name || taxState?.entityIdentity?.legalName || undefined,
        vatNumber: peppolSeller?.vatNumber || taxState?.entityIdentity?.vatNumber || undefined,
        address: peppolSeller?.address || undefined,
        email: userEmail || undefined,
      };
      const r = await acceptQuoteWithSignature(quoteToAccept, {
        signerName: acceptSignerName,
        signatureDataUrl: acceptSignatureDataUrl || "",
        signerUserId: userId || null,
        signerEmail: userEmail || null,
        company,
        plan: planEffectif,
        mode: gate.mode || quoteAcceptMode(planEffectif),
      });
      if (!r.ok) {
        setToast(r.message || "Acceptation refusée.");
        return;
      }
      setFactures(factures.map((x) => (x.id === quoteToAccept.id ? r.quote : x)));
      setSheetAcceptDevis(false);
      setQuoteToAccept(null);
      setAcceptSignatureDataUrl(null);
      const hashHint =
        canViewQuoteHashTrail(planEffectif) && showLegalValidationChrome()
          ? ` · hash ${r.trail.pdfHash.slice(0, 12)}…`
          : "";
      setToast(
        `Devis ${r.quote.id} accepté par ${r.trail.signerName} — PDF verrouillé${hashHint}.`
      );
      // PDF verrouillé disponible en mémoire (getLockedQuotePdf) — pas d'envoi réseau.
      void getLockedQuotePdf(r.quote);
    } finally {
      setAcceptBusy(false);
    }
  };

  const convertirDevis = (quote) => {
    const gate = gateQuoteAction({
      plan: planEffectif,
      roles: cabinetRoles,
      userId,
      quote,
      action: "convert",
    });
    if (!gate.ok) {
      setToast(gate.message || "Conversion réservée à Pro et plus.");
      return;
    }
    const invoiceId = prochainId(factures, "F");
    const conv = convertQuoteToInvoice(quote, { invoiceId });
    if (!conv.ok) {
      setToast(conv.message || "Conversion refusée.");
      return;
    }
    const invoice = { ...conv.invoice };
    if (invoice.peppol) {
      const pep = preparePeppolOutbound({
        invoice,
        seller: peppolSeller,
        profile: profilFiscal,
      });
      invoice.peppolStatus = pep.peppolStatus;
      invoice.peppolBlockedReason = pep.reason;
    }
    setFactures([invoice, ...factures.map((x) => (x.id === quote.id ? conv.quote : x))]);
    setToast(
      invoice.peppol
        ? `Devis ${quote.id} → facture ${invoice.id}. Peppol : ${invoice.peppolStatus} (émission BLOCKED sans AP).`
        : `Devis ${quote.id} converti en facture ${invoice.id}.`
    );
  };

  const envoyerFacture = () => {
    if (!peutEnvoyerFacture) return;
    if (sheetDocMode === "devis") finaliserDevis();
    else finaliserFacture();
  };

  /**
   * P0 — enregistre la dépense (+ snapshot draft optionnel).
   * mode "accept" = accepter l'écriture proposée (DRAFT only, jamais posté).
   * mode "piece" = sauver la pièce seule (exceptions / gates bloquants).
   * @param {"accept"|"piece"} mode
   */
  const ajouterManuel = async (mode = "accept") => {
    if (!peutConfirmerDepense) return;
    if (ocrNeedsConfirm && ocrResult && !ocrConfirmOverride) {
      setToast("Extraction incertaine : coche « Je confirme les montants » avant validation.");
      return;
    }

    const draft =
      expenseDraft ||
      runExpenseDraft({
        confirmed: {
          marchand: mMarchand,
          note: mNote.trim() || (mPhoto ? "Ticket / facture importé" : "Encodé à la main"),
          date: mDate,
          ttc: mMontantNum,
          ht: mHt,
          tva: mTvaMontant,
          tauxTva: mTauxTva,
          invoiceNumber: mInvoiceNumber || null,
          vatNumber: mVatNumber || null,
          hasInvoice: true,
          usagePro: 1,
        },
        ocrConfidence: ocrResult?.confidence ?? null,
        ocrAmbiguous: Boolean(ocrResult?.ambiguous),
        existingExpenses: depenses,
        postedKeys: draftPostedKeys,
        marginalRate: chiffres.analysis?.marginalBurden,
        profile: profilFiscal,
      });

    if (mode === "accept") {
      const bound = assertDraftUiBound(draft.result, {
        engineRunId: draft.result.engineRunId,
        lines: draft.result.lines,
        boundAmounts: draft.result.boundAmounts,
      });
      if (!draft.accept?.ok || !bound.ok) {
        setToast(
          "Impossible d’accepter ce brouillon — corrige les contrôles bloquants (ou enregistre la pièce seule)."
        );
        return;
      }
      if (
        draft.result.status !== "DRAFT" ||
        draft.result.postingId != null ||
        draft.result.ledgerPersisted === true ||
        draft.result.enclosedAutoPostActive === true
      ) {
        setToast("Écriture non proposée : le brouillon n’est pas dans un état acceptable (non posté).");
        return;
      }
    }

    const id = prochainId(depenses, "D");
    const docId = prochainId(docs, "X");
    let justificatif = mPhoto ? mPhoto.nom : null;
    let storagePath = null;
    if (mPhoto?.file && persistence && userId) {
      try {
        const up = await uploadExpenseJustificatif(userId, id, mPhoto.file);
        justificatif = up.path;
        storagePath = up.path;
        try {
          await uploadDocumentOriginal(userId, docId, mPhoto.file, { fileName: mPhoto.nom });
        } catch {
          /* document mirror optional if storage path already on expense */
        }
      } catch {
        setToast("Justificatif non enregistré sur le serveur — dépense créée sans fichier.");
      }
    }
    const source = ocrResult?.ok ? DOCUMENT_SOURCE.OCR : DOCUMENT_SOURCE.MANUAL;
    const expense = buildConfirmedExpense({
      id,
      source,
      justificatif,
      documentId: docId,
      marginalRate: chiffres.analysis?.marginalBurden,
      profile: profilFiscal,
      ocr: ocrResult
        ? {
            confidence: ocrResult.confidence,
            method: ocrResult.extraction?.method,
            ambiguous: ocrResult.ambiguous,
            rawTextLength: ocrResult.extraction?.textLength,
          }
        : null,
      confirmed: {
        marchand: mMarchand,
        note: mNote.trim() || (mPhoto ? "Ticket / facture importé" : "Encodé à la main"),
        date: mDate,
        dueDate: mDueDate || null,
        ttc: mMontantNum,
        tauxTva: mTauxTva,
        invoiceNumber: mInvoiceNumber || null,
        vatNumber: mVatNumber || null,
        currency: ocrResult?.fields?.currency || "EUR",
        ht: ocrResult?.fields?.ht ?? mHt,
        tva: mTvaMontant,
      },
    });

    const draftSnap =
      mode === "accept"
        ? markDraftAccepted({
            ...draft.snapshot,
            documentId: docId,
            engineRunId: draft.result.engineRunId,
          })
        : {
            ...draft.snapshot,
            documentId: docId,
            engineRunId: draft.result.engineRunId,
            acceptedAt: null,
          };

    const expenseWithDraft = {
      ...expense,
      draftJournal: draftSnap,
      draftException: mode !== "accept" || isDraftException(draft.result, controleManuel?.flags || []),
      // Honesty : jamais de posting ledger sur la dépense.
      postingId: null,
      ledgerPersisted: false,
    };

    setDepenses([expenseWithDraft, ...depenses]);
    if (mode === "accept" && draft.result.businessKey) {
      setDraftPostedKeys((prev) =>
        prev.includes(draft.result.businessKey) ? prev : [...prev, draft.result.businessKey]
      );
    }
    setDocs([
      {
        id: docId,
        nom: mPhoto?.nom || `Justificatif ${id}`,
        annee: (mDate || "").slice(0, 4) || "2026",
        source,
        date: mDate || new Date().toISOString().slice(0, 10),
        storagePath,
        linkedExpenseId: id,
        ocrConfidence: expense.ocrConfidence,
        invoiceNumber: expense.invoiceNumber,
        dataset: "user",
      },
      ...docs,
    ]);
    fermerManuel();
    setMMarchand("");
    setMNote("");
    setMMontant("");
    setMTauxTva(21);
    const confLabel =
      expense.ocrConfidence != null ? ` · confiance OCR ${Math.round(expense.ocrConfidence * 100)} %` : "";
    if (mode === "accept") {
      setToast(`Dépense enregistrée · écriture en brouillon (non comptabilisée)${confLabel}`);
    } else {
      setToast(
        `Pièce enregistrée sans accepter le brouillon${confLabel}${
          tvaManuel > 0 ? ` · ${eur(tvaManuel)} TVA estimée` : ""
        }`
      );
    }
  };

  const relancer = (f) => {
    const mark = localReminderMark({
      plan: planEffectif,
      invoiceId: f.id,
      clientEmail: f.clientEmail || f.email,
    });
    const statut = mark.invoiceStatus === "relance_prete" ? "relancée" : "relance_bloquee";
    setFactures(factures.map((x) => (x.id === f.id ? { ...x, statut, reminderBlock: mark.reason } : x)));
    setToast(
      statut === "relance_bloquee"
        ? `Facture ${f.id} : relance non envoyée (${mark.reason || "NO_EMAIL_PROVIDER"}). Aucun faux succès.`
        : `Facture ${f.id} prête à relancer via provider e-mail.`
    );
  };

  const archiverFacture = (f) => {
    setFactures(factures.filter((x) => x.id !== f.id));
    setToast(`Facture ${f.id} archivée`);
    if (persistence && userId) void archiveInvoice(userId, f.id);
  };

  /**
   * Documents-only : storage + liste docs, SANS dépense ni brouillon comptable.
   */
  const enregistrerDocumentSeul = async () => {
    if (!mPhoto?.file && !mPhoto?.nom) {
      setToast("Aucun fichier à enregistrer.");
      return;
    }
    const docId = prochainId(docs, "X");
    const date = new Date().toISOString().slice(0, 10);
    let storagePath = null;
    if (mPhoto?.file && persistence && userId) {
      try {
        const up = await uploadDocumentOriginal(userId, docId, mPhoto.file, { fileName: mPhoto.nom });
        storagePath = up.path;
      } catch (err) {
        setToast(
          err?.message
            ? `Échec import : ${err.message}`
            : "Échec de l'enregistrement du fichier sur le serveur."
        );
        return;
      }
    } else if (mPhoto?.file && (!persistence || !userId)) {
      setToast("Document gardé localement (pas de session serveur) — reconnecte pour le persister.");
    }
    const record = buildDocumentOnlyRecord({
      id: docId,
      nom: mPhoto?.nom || `Document ${docId}`,
      annee: date.slice(0, 4),
      date,
      source: DOCUMENT_SOURCE.MANUAL,
      storagePath,
      fileName: mPhoto?.nom || null,
      statut: "ajouté",
    });
    setDocs([record, ...docs]);
    fermerManuel();
    setToast(
      storagePath
        ? "Document enregistré (sans dépense ni écriture comptable)."
        : "Document ajouté à ta liste (sans dépense ni écriture)."
    );
  };

  /** Impôts « Ajouter » → destination document, pas flux dépense. */
  const ajouterDoc = () => {
    ouvrirImport("document");
  };

  const navProfile = useMemo(
    () =>
      resolveIndepNav({
        taxState,
        legalStructure: taxState.legalStructure,
        independentRegime: taxState.independentRegime,
        comptablePortal,
      }),
    [taxState, comptablePortal]
  );

  const onglets = useMemo(
    () =>
      buildIndepNavItems(navProfile, [
        { cle: "accueil", Icone: Home },
        { cle: "factures", Icone: FileText },
        { cle: "depenses", Icone: Receipt },
        { cle: "impots", Icone: Landmark },
        { cle: "assistant", Icone: MessageCircle },
        { cle: "banque", Icone: Building2 },
        { cle: "comptable_espace", Icone: FileText },
        { cle: "portail_pro", Icone: Building2 },
      ]),
    [navProfile]
  );

  /** Mobile: 4 onglets + Plus (max 5) — Impôts/Auto/Comptable dans Plus. */
  const ongletsMobile = useMemo(
    () => splitIndepMobileNav(onglets, onglet),
    [onglets, onglet]
  );

  useEffect(() => {
    const next = clampNavKey(onglet, navProfile.keys);
    if (next !== onglet) setOnglet(next);
  }, [navProfile.keys, onglet]);

  return (
    <>
      <SyncIndicator className="fixed top-2 right-2 z-[60] md:right-4" />
      <ParametresConfidentialite
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        userId={userId}
        userEmail={userEmail}
        onDeleted={() => onDeconnecter()}
      />
      {showCompanySettings && (
        <CompanySettings
          open={companyOpen}
          onClose={() => setCompanyOpen(false)}
          legalStructure={taxState.legalStructure}
          independentRegime={taxState.independentRegime}
          entityIdentity={taxState.entityIdentity}
          profilFiscal={profilFiscal}
          displayFallback={prenomAffiche}
          onSave={async ({ profilFiscal: nextProfil, entityIdentity: nextEntity }) => {
            setProfilFiscal(nextProfil);
            if (typeof onCompanyIdentitySave === "function") {
              await onCompanyIdentitySave(nextEntity);
            }
          }}
        />
      )}
        {/* barre latérale — desktop */}
        <aside
          className="hidden md:flex fixed left-0 top-0 bottom-0 w-56 xl:w-64 flex-col px-4 py-6 nt-safe-top nt-safe-bottom"
          style={{ background: C.surface, borderRight: `1px solid ${C.line}` }}
        >
          <div className="px-2 mb-8">
            <div className="flex items-center justify-between">
              <div className="nt-display text-xl" style={{ color: C.brand }}>
                jovatax
              </div>
              <PlanBadge
                plan={planEffectif}
                onClick={() => setSheetPlans(true)}
                pendingLabel={
                  billingChoice.chosenPlan !== planEffectif && billingChoice.chosenPlan !== "essentiel"
                    ? billingUi.detail
                    : null
                }
              />
            </div>
            <div className="text-xs" style={{ color: C.muted }}>
              {navProfile.tagline}
            </div>
          </div>
          <nav className="space-y-1" data-testid="indep-nav-desktop">
            {onglets.map(({ cle, label, Icone }) => (
              <button
                key={cle}
                onClick={() => setOnglet(cle)}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium"
                style={{
                  background: onglet === cle ? C.paper : "transparent",
                  color: onglet === cle ? C.ink : C.muted,
                }}
              >
                <Icone size={18} />
                {label}
              </button>
            ))}
          </nav>
          <div className="mt-auto px-2 text-xs" style={{ color: C.muted }}>
            <div>{prenomAffiche} · {workspaceSituationLabel(taxState, nombreBiens)}</div>
            <div className="mt-1">
              {comptable?.type === "autre" ? `Comptable : ${comptable.nom || comptable.email}` : "Comptable : géré ici"}
            </div>
            <button onClick={onChangerProfil} className="mt-2 underline underline-offset-2">
              Changer de profil
            </button>
            {showCompanySettings && (
              <button
                type="button"
                onClick={() => setCompanyOpen(true)}
                className="mt-2 underline underline-offset-2 block text-left"
                data-testid="company-settings-open-desktop"
              >
                Paramètres —{" "}
                {taxState.legalStructure === "asbl"
                  ? "Association"
                  : taxState.legalStructure === "societe"
                    ? "Société"
                    : "Entreprise"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="mt-2 underline underline-offset-2 block text-left"
            >
              Paramètres — Confidentialité
            </button>
            {typeof onOpenThemeSettings === "function" && (
              <button
                type="button"
                onClick={onOpenThemeSettings}
                className="mt-2 underline underline-offset-2 block text-left"
                data-testid="theme-settings-open-desktop"
              >
                Paramètres — Thème{themeLabelText ? ` (${themeLabelText})` : ""}
              </button>
            )}
            <button onClick={onDeconnecter} className="mt-1 underline underline-offset-2 block">
              Se déconnecter
            </button>
          </div>
        </aside>

        <main className="nt-main-pad-mobile md:ml-56 xl:ml-64 px-4 md:px-8 lg:px-10 pt-6 pb-28 md:pb-12 max-w-3xl xl:max-w-4xl nt-safe-top">
          {donneesExemple && (
            <div className="rounded-xl px-4 py-3 mb-4 flex items-center justify-between gap-3 text-xs" role="note" style={{ background: C.paper, color: C.l1 }}>
              <span>Les factures, dépenses et documents affichés sont des exemples, pas tes données.</span>
              <button onClick={viderExemples} className="shrink-0 underline underline-offset-2 font-medium" style={{ color: C.ink }}>
                Repartir de zéro
              </button>
            </div>
          )}
          {!donneesExemple && factures.length === 0 && depenses.length === 0 && (
            <div className="rounded-xl px-4 py-3 mb-4 flex flex-col gap-2 text-xs" role="note" style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.l1 }} data-testid="blank-slate-banner">
              <span>Ton dossier est vide — aucune facture ni montant fictif. Ajoute ta première pièce réelle.</span>
              <button type="button" onClick={chargerExemples} className="self-start underline underline-offset-2 font-medium" style={{ color: C.link }}>
                Optionnel : charger un jeu d&apos;exemple pour explorer
              </button>
            </div>
          )}
          <div className="md:hidden flex items-center justify-end gap-3 mb-2 flex-wrap">
            <PlanBadge
              plan={planEffectif}
              onClick={() => setSheetPlans(true)}
              pendingLabel={
                billingChoice.chosenPlan !== planEffectif && billingChoice.chosenPlan !== "essentiel"
                  ? billingUi.detail
                  : null
              }
            />
            {showCompanySettings && (
              <button
                type="button"
                onClick={() => setCompanyOpen(true)}
                className="text-xs underline underline-offset-2"
                style={{ color: C.muted }}
                data-testid="company-settings-open-mobile"
              >
                Entreprise
              </button>
            )}
            <button type="button" onClick={() => setPrivacyOpen(true)} className="text-xs underline underline-offset-2" style={{ color: C.muted }}>
              Confidentialité
            </button>
            {typeof onOpenThemeSettings === "function" && (
              <button
                type="button"
                onClick={onOpenThemeSettings}
                className="text-xs underline underline-offset-2"
                style={{ color: C.muted }}
                data-testid="theme-settings-open-mobile"
              >
                Thème
              </button>
            )}
            <button onClick={onChangerProfil} className="text-xs underline underline-offset-2" style={{ color: C.muted }}>
              Changer de profil
            </button>
          </div>
          {onglet === "accueil" && (
            <>
              <FiscalSituationBanner
                state={taxState}
                structureLabel={navProfile.structureLabel}
                bannerNote={navProfile.bannerNote}
              />
              <Accueil
                chiffres={chiffres}
                netBloc={netBloc}
                alertes={alertes}
                taches={tachesAccueil}
                confiance={tableau.confidence}
                factures={factures}
                onNav={setOnglet}
                onNouvelleFacture={() => ouvrirSheetFacture("facture")}
                onScan={() => void ouvrirScan()}
                prenom={prenomAffiche}
                homeCopy={navProfile.copy}
                showProCtas={navProfile.showProHomeCtas}
              />
              {(nombreBiens > 0 || biens.length > 0 || taxState.modules.ippImmobilier) && (
                <RealEstatePanel
                  biens={biens}
                  onChange={setBiens}
                  C={C}
                  eur={eur}
                  Carte={Carte}
                  Sheet={Sheet}
                  Titre={Titre}
                />
              )}
            </>
          )}
          {onglet === "factures" && navProfile.visible.factures && (
            <Factures
              factures={factures}
              onRelancer={relancer}
              onNouvelle={() => ouvrirSheetFacture("facture")}
              onNouveauDevis={() => ouvrirSheetFacture("devis")}
              onConvertirDevis={convertirDevis}
              onAccepterDevis={ouvrirAcceptationDevis}
              onPeppolSend={envoyerFacturePeppol}
              onArchiver={archiverFacture}
              peppolEdgeEnabled={isPeppolEdgeEnabled()}
              plan={planEffectif}
              cabinetRoles={cabinetRoles}
              userId={userId}
            />
          )}
          {onglet === "depenses" && navProfile.visible.depenses && (
            <Depenses
              depenses={depenses}
              tvaRecuperable={chiffres.analysis.vat.deductible}
              onScan={() => void ouvrirScan()}
              onUpload={() => ouvrirImport("expense")}
              onManuel={() => {
                capturePurposeRef.current = "expense";
                resetOcrFormExtras();
                setSheetManuel(true);
              }}
            />
          )}
          {onglet === "impots" && (
            <Impots
              chiffres={chiffres}
              factures={factures}
              depenses={depenses}
              docs={docs}
              onAjoutDoc={ajouterDoc}
              comptable={comptable}
              rdv={rdv}
              onOuvrirRdv={ouvrirRdv}
              plan={planEffectif}
              tableau={tableau}
              conseils={conseils}
              profil={profilFiscal}
              onRepondre={() => setOnglet("assistant")}
              onOuvrirAbonnement={() => setSheetPlans(true)}
              onOpenSimulation={() => setSheetSimulation(true)}
              onEnvoyer={() => {
                telechargerDossier({ factures, depenses, chiffres });
                if (comptable?.email) {
                  window.location.href = `mailto:${encodeURIComponent(comptable.email)}?subject=${encodeURIComponent("Mon dossier jovatax")}&body=${encodeURIComponent("Bonjour,\n\nTu trouveras mon dossier en pièce jointe (fichier CSV téléchargé depuis jovatax).\n\nMerci !")}`;
                }
                setToast(comptable?.email ? "Dossier téléchargé : joins le fichier CSV à l'e-mail qui vient de s'ouvrir." : "Dossier téléchargé (CSV) : transmets-le à ton comptable.");
              }}
            />
          )}
          {onglet === "assistant" && (
            <Assistant
              plan={planEffectif}
              profil={profilFiscal}
              factures={factures}
              depenses={depenses}
              documentCourant={depenses[0]}
              onProfil={setProfilFiscal}
              onRelancer={(id) => {
                const f = factures.find((x) => x.id === id);
                if (f) relancer(f);
              }}
              onUpgrade={() => setSheetPlans(true)}
              primarySituation={taxState.primarySituation}
              modules={taxState.modules}
              secondarySituations={taxState.secondarySituations}
              nombreBiens={nombreBiens}
              onOpenModule={(module) => setOnglet(clampNavKey(module, navProfile.keys))}
              userId={userId}
              onToast={setToast}
            />
          )}
          {onglet === "assistant" && planAtLeast(planEffectif, "standard_plus") && (
            <ProPlusTools
              plan={planEffectif}
              userId={userId || "local"}
              persistence={persistence}
              factures={factures}
              depenses={depenses}
              Carte={Carte}
              C={C}
              onToast={setToast}
            />
          )}
          {onglet === "banque" && navProfile.visible.banque && (
            <Banque
              plan={planEffectif}
              userId={userId}
              factures={factures}
              depenses={depenses}
              dashboardRun={tableau}
              onFacturesUpdate={setFactures}
              onUpgrade={() => setSheetPlans(true)}
            />
          )}
          {onglet === "comptable_espace" && (
            <EspaceComptable plan={planEffectif} userId={userId} onUpgrade={() => setSheetPlans(true)} />
          )}
          {onglet === "portail_pro" && navProfile.visible.portail_pro && (
            <div>
              <Titre eyebrow="Espace Pro">Mes clients</Titre>
              <PortailComptable />
            </div>
          )}
        </main>

        {/* FAB action principale — Facturer / Recette selon structure */}
        {navProfile.showInvoiceFab && (
        <button
          type="button"
          className="nt-fab md:hidden"
          onClick={() => ouvrirSheetFacture("facture")}
          aria-label={navProfile.copy.fabLabel}
        >
          <Plus size={24} strokeWidth={2.25} />
        </button>
        )}

        {/* barre du bas — 4 onglets + Plus (cibles ≥ 48px) */}
        <nav
          className="nt-tabbar md:hidden fixed bottom-0 left-0 right-0 flex nt-safe-x"
          style={{ borderTop: "1px solid rgba(20,22,31,0.08)" }}
          aria-label="Navigation principale"
        >
          {ongletsMobile.primary.map(({ cle, label, Icone }) => (
            <button
              key={cle}
              type="button"
              onClick={() => setOnglet(cle)}
              className="flex-1 flex flex-col items-center gap-0.5 py-2"
              style={{ color: onglet === cle ? C.ink : C.muted }}
              aria-current={onglet === cle ? "page" : undefined}
            >
              <Icone size={20} />
              <span className="font-medium" style={{ fontSize: 11 }}>
                {label}
              </span>
              <span className="nt-tab-dot" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSheetPlus(true)}
            className="flex-1 flex flex-col items-center gap-0.5 py-2"
            style={{ color: ongletsMobile.plusActive ? C.ink : C.muted }}
            aria-current={ongletsMobile.plusActive ? "page" : undefined}
            aria-haspopup="dialog"
          >
            <MoreHorizontal size={20} />
            <span className="font-medium" style={{ fontSize: 11 }}>
              Plus
            </span>
            <span className="nt-tab-dot" aria-hidden="true" />
          </button>
        </nav>

        <Sheet open={sheetPlus} onClose={() => setSheetPlus(false)} titre="Plus">
          <div className="space-y-1">
            {ongletsMobile.plus.map(({ cle, label, Icone }) => (
              <button
                key={cle}
                type="button"
                onClick={() => {
                  setOnglet(cle);
                  setSheetPlus(false);
                }}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-3.5 text-sm font-medium min-h-[52px]"
                style={{
                  background: onglet === cle ? C.paper : "transparent",
                  color: onglet === cle ? C.ink : C.l1,
                }}
              >
                <Icone size={18} aria-hidden="true" />
                {label}
              </button>
            ))}
            {navProfile.showInvoiceFab && (
            <button
              type="button"
              onClick={() => {
                setSheetPlus(false);
                ouvrirSheetFacture("facture");
              }}
              className="nt-action w-full flex items-center gap-3 rounded-xl px-3 py-3.5 text-sm font-medium min-h-[52px] mt-2"
              style={{ background: C.brand, color: C.onBrand }}
            >
              <Plus size={18} aria-hidden="true" /> {navProfile.copy.fabLabel}
            </button>
            )}
            {navProfile.showInvoiceFab && (
            <button
              type="button"
              onClick={() => {
                setSheetPlus(false);
                ouvrirSheetFacture("devis");
              }}
              className="nt-action w-full flex items-center gap-3 rounded-xl px-3 py-3.5 text-sm font-medium min-h-[52px]"
              style={{ background: C.surface, border: "1px solid rgba(20,22,31,0.08)", color: C.ink }}
              data-testid="plus-new-quote"
            >
              <Plus size={18} aria-hidden="true" /> Nouveau devis
            </button>
            )}
            {navProfile.showProHomeCtas && (
            <button
              type="button"
              onClick={() => {
                setSheetPlus(false);
                void ouvrirScan();
              }}
              className="nt-action w-full flex items-center gap-3 rounded-xl px-3 py-3.5 text-sm font-medium min-h-[52px]"
              style={{ background: C.surface, border: "1px solid rgba(20,22,31,0.08)", color: C.ink }}
            >
              <Camera size={18} aria-hidden="true" /> Scanner un ticket
            </button>
            )}
          </div>
        </Sheet>

        {/* Acceptation devis — simple (Free/Starter) ou canvas (Plus+) ; pas eIDAS */}
        <Sheet
          open={sheetAcceptDevis}
          onClose={() => {
            if (acceptBusy) return;
            setSheetAcceptDevis(false);
            setQuoteToAccept(null);
            setAcceptSignatureDataUrl(null);
          }}
          titre={quoteToAccept ? `Accepter ${quoteToAccept.id}` : "Accepter le devis"}
        >
          {quoteToAccept && (
            <div data-testid="quote-accept-sheet">
              <p className="text-sm mb-3" style={{ color: C.muted }}>
                {quoteAcceptMode(planEffectif) === "canvas"
                  ? `Signature manuscrite ou à l'écran pour ${quoteToAccept.client}`
                  : `Confirmer l'acceptation pour ${quoteToAccept.client}`}
                {quoteToAccept.ht != null
                  ? ` · ${eur(quoteToAccept.ht * (1 + (Number(quoteToAccept.tva) || 21) / 100))}`
                  : ""}
                . Le PDF sera verrouillé avec l&apos;identité du signataire et la date.
              </p>
              <label className="block text-sm mb-1" style={{ color: C.ink }} htmlFor="quote-signer-name">
                Nom du signataire
              </label>
              <input
                id="quote-signer-name"
                type="text"
                value={acceptSignerName}
                onChange={(e) => setAcceptSignerName(e.target.value)}
                className="w-full rounded-xl px-3 py-3 mb-4 min-h-[48px]"
                style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.ink }}
                autoComplete="name"
                data-testid="quote-signer-name"
              />
              {quoteAcceptMode(planEffectif) === "canvas" ? (
                <>
                  <p className="text-sm mb-2" style={{ color: C.ink }}>
                    Signature
                  </p>
                  <QuoteSignaturePad onChange={setAcceptSignatureDataUrl} />
                  <p className="text-xs mt-2 mb-4" style={{ color: C.muted }} data-testid="quote-accept-eidas-note">
                    {testerFacingBlockedCopy(
                      "Méthode handwritten_canvas — pas de fournisseur eIDAS (signature électronique qualifiée) dans ce P0.",
                      "Signature manuscrite / à l'écran. Pas de signature électronique qualifiée pour l'instant."
                    )}
                  </p>
                </>
              ) : (
                <p className="text-xs mb-4" style={{ color: C.muted }} data-testid="quote-accept-simple-note">
                  Acceptation simple (Free / Starter). La signature à l&apos;écran est disponible dès Plus.
                </p>
              )}
              <button
                type="button"
                onClick={() => void confirmerAcceptationDevis()}
                disabled={
                  acceptBusy ||
                  !acceptSignerName.trim() ||
                  (quoteAcceptMode(planEffectif) === "canvas" && !acceptSignatureDataUrl)
                }
                className="nt-action w-full rounded-xl py-3.5 text-sm font-medium min-h-[48px]"
                style={{
                  background:
                    acceptBusy ||
                    !acceptSignerName.trim() ||
                    (quoteAcceptMode(planEffectif) === "canvas" && !acceptSignatureDataUrl)
                      ? C.line
                      : C.brand,
                  color:
                    acceptBusy ||
                    !acceptSignerName.trim() ||
                    (quoteAcceptMode(planEffectif) === "canvas" && !acceptSignatureDataUrl)
                      ? C.muted
                      : "#fff",
                }}
                data-testid="quote-accept-confirm"
              >
                {acceptBusy ? "Verrouillage…" : "Confirmer l'acceptation"}
              </button>
            </div>
          )}
        </Sheet>

        {/* nouvelle facture / devis (Module A P0) */}
        <Sheet
          open={sheetFacture}
          onClose={() => setSheetFacture(false)}
          titre={sheetDocMode === "devis" ? "Nouveau devis" : "Nouvelle facture"}
        >
            <>
              <div className="flex gap-2 mb-4" role="tablist" aria-label="Type de document">
                {[
                  { id: "facture", label: "Facture" },
                  { id: "devis", label: "Devis" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={sheetDocMode === m.id}
                    onClick={() => setSheetDocMode(m.id)}
                    className="flex-1 rounded-xl py-2.5 text-sm font-medium min-h-[44px]"
                    style={{
                      background: sheetDocMode === m.id ? C.brand : C.paper,
                      color: sheetDocMode === m.id ? "#fff" : C.ink,
                    }}
                    data-testid={`sheet-doc-mode-${m.id}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {sheetDocMode === "devis" && (
                <p className="text-xs mb-3" style={{ color: C.muted }} data-testid="quote-honesty-note">
                  Un devis n&apos;est pas une facture : hors chiffre d&apos;affaires jusqu&apos;à conversion. Aucun envoi
                  e-mail / Peppol simulé.
                </p>
              )}
              {showCompanySettings && sheetDocMode === "facture" && !sellerPeppolReadiness(peppolSeller).ready && (
                <button
                  type="button"
                  onClick={() => {
                    setSheetFacture(false);
                    setCompanyOpen(true);
                  }}
                  className="w-full text-left rounded-xl px-3 py-2.5 mb-3 text-xs"
                  style={{ background: C.paper, color: C.l1, border: `1px solid ${C.line}` }}
                  data-testid="company-settings-from-invoice"
                >
                  Identité vendeur incomplète pour Peppol —{" "}
                  <span className="underline underline-offset-2" style={{ color: C.ink }}>
                    compléter dans Paramètres entreprise
                  </span>
                  . Les infos déjà enregistrées sont réutilisées (pas de re-saisie à chaque facture).
                </button>
              )}
              {showCompanySettings && peppolSeller?.name && peppolSeller.name !== prenomAffiche && (
                <p className="text-xs mb-3" style={{ color: C.muted }} data-testid="invoice-seller-reuse">
                  Émetteur : {peppolSeller.name}
                  {peppolSeller.enterpriseNumber ? ` · ${peppolSeller.enterpriseNumber}` : ""}
                </p>
              )}
              <Champ label="Pour qui ?">
                <div className="flex flex-wrap gap-2 mb-2">
                  {clientsList.map((c) => (
                    <button
                      key={c.nom}
                      onClick={() => selectionnerClient(c)}
                      aria-pressed={client === c.nom}
                      className="rounded-full px-3 py-1.5 text-sm"
                      style={{
                        background: client === c.nom ? C.brand : C.paper,
                        color: client === c.nom ? "#fff" : C.ink,
                        border: `1px solid ${client === c.nom ? C.brand : C.line}`,
                      }}
                    >
                      {c.nom}
                    </button>
                  ))}
                </div>
                <input
                  value={clientsList.some((c) => c.nom === client) ? "" : client}
                  onChange={(e) => {
                    setClient(e.target.value);
                    setClientType("particulier");
                    setNumeroEntreprise("");
                  }}
                  placeholder="ou tape un nouveau nom"
                  className="w-full rounded-xl px-3 py-2.5 text-sm"
                  style={inputStyle}
                />
              </Champ>

              {client && (
                <Champ label="C'est qui ?">
                  <div className="flex gap-2">
                    <button
                      onClick={() => setClientType("particulier")}
                      aria-pressed={clientType === "particulier"}
                      className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                      style={{
                        background: clientType === "particulier" ? C.brand : C.paper,
                        color: clientType === "particulier" ? "#fff" : C.ink,
                      }}
                    >
                      Particulier
                    </button>
                    <button
                      onClick={() => setClientType("pro")}
                      aria-pressed={clientType === "pro"}
                      className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                      style={{
                        background: clientType === "pro" ? C.brand : C.paper,
                        color: clientType === "pro" ? "#fff" : C.ink,
                      }}
                    >
                      Professionnel (TVA)
                    </button>
                  </div>
                </Champ>
              )}

              {clientType === "pro" && (
                <Champ
                  label="Numéro d'entreprise du client"
                  aide="Obligatoire pour la facturation électronique Peppol, en vigueur depuis le 1ᵉʳ janvier 2026 entre assujettis TVA belges."
                >
                  <input
                    value={numeroEntreprise}
                    onChange={(e) => setNumeroEntreprise(e.target.value)}
                    placeholder="BE0123.456.789"
                    className="w-full rounded-xl px-3 py-2.5 nt-mono text-sm"
                    style={inputStyle}
                  />
                  {numeroEntreprise && !numeroEntrepriseValide(numeroEntreprise) && (
                    <div className="text-xs mt-1.5" style={{ color: C.alert }}>
                      Format attendu : BE0123.456.789
                    </div>
                  )}
                </Champ>
              )}

              {sheetDocMode === "facture" && clientType === "pro" && limitePeppol && (
                <LockedFeature
                  title="Facturation Peppol"
                  description="La facturation aux professionnels (et la connexion Peppol, à venir) est réservée à l'offre Premium."
                  required="Premium"
                  onUpgrade={() => setSheetPlans(true)}
                />
              )}

              <Champ label="Tu as fait quoi ?">
                <input
                  value={objet}
                  onChange={(e) => setObjet(e.target.value)}
                  placeholder="Installation réseau, 2 jours"
                  className="w-full rounded-xl px-3 py-2.5 text-sm"
                  style={inputStyle}
                />
              </Champ>

              <Champ label="Tu demandes combien ?" aide="Hors TVA.">
                <input
                  value={montant}
                  onChange={(e) => setMontant(e.target.value)}
                  inputMode="decimal"
                  placeholder="1 200"
                  className="w-full rounded-xl px-3 py-2.5 nt-mono text-lg"
                  style={inputStyle}
                />
              </Champ>

              <Champ label="Quel taux de TVA ?" aide="21 % par défaut. 12 % pour l'horeca notamment, 6 % pour la rénovation de logements anciens ou certains biens de première nécessité.">
                <div className="flex gap-2">
                  {[21, 12, 6].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTauxTva(t)}
                      aria-pressed={tauxTva === t}
                      className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                      style={{
                        background: tauxTva === t ? C.brand : C.paper,
                        color: tauxTva === t ? "#fff" : C.ink,
                      }}
                    >
                      {t} %
                    </button>
                  ))}
                </div>
              </Champ>

              <CheckFlagsPanel flags={controleFacture?.flags} title="Jovatax Check — facture" />

              {sheetDocMode === "facture" && peppolFacturePreview && (
                <div className="rounded-xl p-3 mb-4 text-xs" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
                  <div className="font-medium mb-1" style={{ color: C.ink }}>Préparation Peppol (sans envoi réseau)</div>
                  <p style={{ color: C.l1 }}>
                    Statut : <strong>BLOCKED</strong> — {peppolFacturePreview.reason}
                  </p>
                  {peppolFacturePreview.stages?.ubl?.status === "ok" && (
                    <p className="mt-1" style={{ color: C.muted }}>
                      UBL généré ({peppolFacturePreview.stages.ubl.bytes} octets). Émission Access Point non branchée.
                    </p>
                  )}
                  {peppolFacturePreview.stages?.validation?.status === "failed" && (
                    <CheckFlagsPanel flags={peppolFacturePreview.stages.validation.flags} title="Validation Peppol" />
                  )}
                  <p className="mt-2 opacity-70">{peppolFacturePreview.legalNote}</p>
                </div>
              )}

              <div className="rounded-2xl p-4 mb-4" style={{ background: C.paper }}>
                <div className="flex justify-between text-sm mb-2">
                  <span style={{ color: C.muted }}>Le client paiera</span>
                  <span className="nt-mono" style={{ color: C.ink }}>
                    {eur(montantNum * (1 + tauxTva / 100))}
                  </span>
                </div>
                <div className="flex justify-between text-sm mb-2">
                  <span style={{ color: C.muted }}>Tu mets de côté</span>
                  <span className="nt-mono" style={{ color: C.l1 }}>
                    {eur(miseDeCote.setAside)}
                  </span>
                </div>
                <div className="text-xs mb-2" style={{ color: C.muted }}>
                  {eur(miseDeCote.setAsideVat)} de TVA + {eur(miseDeCote.setAsideTax)} d'impôt et cotisations ({Math.round(miseDeCote.burden * 100)} % à ton niveau de revenus)
                </div>
                <div className="flex justify-between text-sm pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
                  <span style={{ color: C.ink }}>Il te reste</span>
                  <span className="nt-mono font-medium" style={{ color: C.mine }}>
                    {eur(montantNum - miseDeCote.setAsideTax)}
                  </span>
                </div>
              </div>

              {sheetDocMode === "facture" && clientType === "pro" && !limitePeppol && (
                <div className="flex items-start gap-2 mb-4 text-xs" style={{ color: C.l1 }} data-testid="peppol-create-status">
                  <Landmark size={14} className="shrink-0 mt-0.5" />
                  <span>
                    <strong>Peppol : {PEPPOL_BETA_STATUS}.</strong> {PEPPOL_EMISSION_UNAVAILABLE} La facture est
                    enregistrée ici ; tu peux la transmettre via ton Access Point externe.
                  </span>
                </div>
              )}

              {sheetDocMode === "facture" && !limiteFacturesAtteinte ? (
                !isPremiumLike(planEffectif) && (
                  <div className="text-xs mb-4" style={{ color: C.muted }}>
                    {facturesCetteSemaine} / {PLANS.essentiel.facturesParSemaine} factures créées cette semaine sur l'offre Essentiel.
                  </div>
                )
              ) : sheetDocMode === "facture" && limiteFacturesAtteinte ? (
                <LockedFeature
                  title="Limite hebdomadaire atteinte"
                  description={`Tu as créé ${PLANS.essentiel.facturesParSemaine} factures cette semaine, la limite de l'offre Essentiel. Passe à Premium pour un usage illimité.`}
                  required="Premium"
                  onUpgrade={() => setSheetPlans(true)}
                />
              ) : null}

              <button
                onClick={envoyerFacture}
                disabled={!peutEnvoyerFacture}
                className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
                style={{
                  background: !peutEnvoyerFacture ? C.line : C.brand,
                  color: !peutEnvoyerFacture ? C.muted : "#fff",
                }}
                data-testid="sheet-doc-submit"
              >
                <Send size={16} /> {sheetDocMode === "devis" ? "Enregistrer le devis" : "Créer la facture"}
              </button>
            </>
        </Sheet>

        <input
          ref={champPhoto}
          type="file"
          accept="image/*"
          aria-hidden="true"
          tabIndex={-1}
          data-testid="input-capture-photo"
          style={FILE_INPUT_SAFE_STYLE}
          onChange={photoChoisie}
        />
        <input
          ref={champPdf}
          type="file"
          accept="image/*,application/pdf,.pdf"
          aria-hidden="true"
          tabIndex={-1}
          data-testid="input-import-file"
          style={FILE_INPUT_SAFE_STYLE}
          onChange={photoChoisie}
        />

        {/* dépense manuelle / revue OCR / document seul */}
        <Sheet
          open={sheetManuel}
          onClose={fermerManuel}
          titre={
            mPhoto?.purpose === "document"
              ? "Enregistrer le document"
              : mPhoto
                ? ocrBusy
                  ? "Analyse OCR…"
                  : "Vérifie l'extraction"
                : "Encoder une dépense"
          }
        >
          {mPhoto?.purpose === "document" && (
            <div className="mb-4">
              <div className="flex items-center gap-3 rounded-2xl p-3 mb-4" style={{ background: C.paper }}>
                {mPhoto.url ? (
                  <img src={mPhoto.url} alt="Document" className="w-16 h-16 rounded-xl object-cover shrink-0" />
                ) : (
                  <div
                    className="w-16 h-16 rounded-xl flex items-center justify-center shrink-0 text-xs font-medium"
                    style={{ background: C.line, color: C.ink }}
                  >
                    {mPhoto.isPdf ? "PDF" : "Fichier"}
                  </div>
                )}
                <div className="text-xs min-w-0" style={{ color: C.muted }}>
                  <div className="font-medium truncate" style={{ color: C.ink }}>
                    {mPhoto.nom}
                  </div>
                  <div className="mt-1">Document seul — pas de dépense, pas d&apos;écriture comptable.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void enregistrerDocumentSeul()}
                className="nt-action w-full rounded-2xl py-3.5 font-medium"
                style={{ background: C.brand, color: C.onBrand }}
                data-testid="btn-save-document-only"
              >
                Enregistrer le document
              </button>
              <p className="text-[11px] mt-2 text-center" style={{ color: C.muted }}>
                L&apos;original est conservé dans tes documents. Aucune validation automatique.
              </p>
            </div>
          )}
          {mPhoto && mPhoto.purpose !== "document" && (
            <div className="flex items-center gap-3 rounded-2xl p-3 mb-4" style={{ background: C.paper }}>
              {mPhoto.url ? (
                <img src={mPhoto.url} alt="Justificatif" className="w-16 h-16 rounded-xl object-cover shrink-0" />
              ) : (
                <div
                  className="w-16 h-16 rounded-xl flex items-center justify-center shrink-0 text-xs font-medium"
                  style={{ background: C.line, color: C.ink }}
                >
                  PDF
                </div>
              )}
              <div className="text-xs min-w-0" style={{ color: C.muted }}>
                <div className="font-medium truncate" style={{ color: C.ink }}>
                  {mPhoto.nom}
                </div>
                {ocrBusy ? (
                  <div className="flex items-center gap-1.5 mt-1">
                    <Loader2 size={12} className="animate-spin" /> OCR en cours (lecture réelle du fichier)…
                  </div>
                ) : ocrResult ? (
                  <div className="mt-1">
                    OCR {ocrResult.extraction?.method} · confiance{" "}
                    <span style={{ color: C.ink }}>{Math.round((ocrResult.confidence || 0) * 100)} %</span>
                    {ocrResult.cloudOcr?.status === "BLOCKED" ? " · cloud BLOCKED" : ""}
                  </div>
                ) : ocrError ? (
                  <div className="mt-1" style={{ color: C.warn || C.muted }}>
                    {ocrError}
                  </div>
                ) : (
                  <div className="mt-1">Fichier joint — corrige les champs puis confirme.</div>
                )}
              </div>
            </div>
          )}
          {mPhoto?.purpose !== "document" && ocrResult?.warnings?.length > 0 && (
            <div className="text-xs rounded-xl px-3 py-2 mb-3" style={{ background: C.paper, color: C.muted }}>
              {ocrResult.warnings.slice(0, 3).join(" · ")}
            </div>
          )}
          {mPhoto?.purpose !== "document" && ocrDuplicate.isDuplicate && (
            <div className="text-xs rounded-xl px-3 py-2 mb-3 flex gap-2 items-start" style={{ background: C.paper, color: C.ink }}>
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{ocrDuplicate.reason}</span>
            </div>
          )}
          {mPhoto?.purpose !== "document" && (
          <>
          <Champ label="Chez qui ?">
            <input
              value={mMarchand}
              onChange={(e) => setMMarchand(e.target.value)}
              placeholder="Brico, Colruyt, Bpost…"
              className="w-full rounded-xl px-3 py-2.5 text-sm"
              style={inputStyle}
            />
          </Champ>
          <Champ label="N° facture" aide="Extrait par OCR si présent — corrigeable.">
            <input
              value={mInvoiceNumber}
              onChange={(e) => setMInvoiceNumber(e.target.value)}
              placeholder="FAC-2026-0847"
              className="w-full rounded-xl px-3 py-2.5 text-sm nt-mono"
              style={inputStyle}
            />
          </Champ>
          <Champ label="N° TVA / BCE fournisseur">
            <input
              value={mVatNumber}
              onChange={(e) => setMVatNumber(e.target.value)}
              placeholder="BE0123.456.789"
              className="w-full rounded-xl px-3 py-2.5 text-sm nt-mono"
              style={inputStyle}
            />
          </Champ>
          <Champ label="Date">
            <input
              type="date"
              value={mDate}
              onChange={(e) => setMDate(e.target.value)}
              className="w-full rounded-xl px-3 py-2.5 text-sm"
              style={inputStyle}
            />
          </Champ>
          <Champ label="Échéance" aide="Optionnel.">
            <input
              type="date"
              value={mDueDate}
              onChange={(e) => setMDueDate(e.target.value)}
              className="w-full rounded-xl px-3 py-2.5 text-sm"
              style={inputStyle}
            />
          </Champ>
          <Champ label="C'est pour quoi ?" aide="Quelques mots suffisent (repas client, carburant, logiciel…) : ça détermine ce qui est déductible.">
            <input
              value={mNote}
              onChange={(e) => setMNote(e.target.value)}
              placeholder="Repas client, carburant, écran…"
              className="w-full rounded-xl px-3 py-2.5 text-sm"
              style={inputStyle}
            />
          </Champ>
          <Champ label="Combien as-tu payé ?" aide="Le montant total du ticket, TVA comprise.">
            <input
              value={mMontant}
              onChange={(e) => setMMontant(e.target.value)}
              inputMode="decimal"
              placeholder="49,90"
              className="w-full rounded-xl px-3 py-2.5 nt-mono text-lg"
              style={inputStyle}
            />
          </Champ>
          <Champ label="Quel taux de TVA ?" aide="21 % par défaut. 12 % pour l'horeca notamment, 6 % pour certains biens de première nécessité, 0 % si la dépense n'a pas de TVA (ex. assurance, taxe).">
            <div className="flex gap-2">
              {[21, 12, 6, 0].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMTauxTva(t)}
                  aria-pressed={mTauxTva === t}
                  className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                  style={{
                    background: mTauxTva === t ? C.brand : C.paper,
                    color: mTauxTva === t ? "#fff" : C.ink,
                  }}
                >
                  {t} %
                </button>
              ))}
            </div>
          </Champ>
          {ocrNeedsConfirm && ocrResult && (
            <label className="flex items-start gap-2 mb-3 text-xs" style={{ color: C.ink }}>
              <input
                type="checkbox"
                checked={ocrConfirmOverride}
                onChange={(e) => setOcrConfirmOverride(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Je confirme les montants et le fournisseur — l&apos;OCR ne devient pas vérité comptable sans validation
                {ocrResult.ambiguous ? " (extraction ambiguë)" : ""}.
              </span>
            </label>
          )}
          {controleManuel && (
            <>
              <div className="text-xs mb-3" style={{ color: tvaManuel > 0 ? C.mine : C.muted }}>
                {tvaManuel > 0 ? `${eur(tvaManuel)} de TVA récupérable` : "TVA non récupérable sur cette dépense"}
                {ocrResult?.enginePreview?.fiscal?.treatment
                  ? ` · compta : ${ocrResult.enginePreview.fiscal.treatment}`
                  : ""}
              </div>
              <CheckFlagsPanel flags={controleManuel.result?.flags || controleManuel.flags} />
              <ControleDocument controle={controleManuel} />
            </>
          )}
          {expenseDraft?.result && mMontantNum > 0 && !ocrBusy && (
            <DraftProposalPanel draft={expenseDraft} eur={eur} colors={C} />
          )}
          <button
            onClick={() => void ajouterManuel("accept")}
            disabled={!peutAccepterBrouillon}
            className="nt-action w-full rounded-2xl py-3.5 font-medium mb-2"
            style={{
              background: !peutAccepterBrouillon ? C.line : C.brand,
              color: !peutAccepterBrouillon ? C.muted : "#fff",
            }}
          >
            {ocrBusy
              ? "OCR en cours…"
              : peutAccepterBrouillon
                ? "Accepter le brouillon"
                : "Accepter le brouillon (bloqué)"}
          </button>
          <button
            onClick={() => void ajouterManuel("piece")}
            disabled={!peutConfirmerDepense}
            className="nt-action w-full rounded-2xl py-3 text-sm font-medium mb-2"
            style={{
              background: C.surface,
              color: !peutConfirmerDepense ? C.muted : C.ink,
              border: `1px solid ${C.line}`,
            }}
          >
            Dépense sans accepter le brouillon
          </button>
          {mPhoto && (
            <button
              type="button"
              onClick={() => void enregistrerDocumentSeul()}
              className="nt-action w-full rounded-2xl py-3 text-sm font-medium"
              style={{
                background: C.paper,
                color: C.ink,
                border: `1px solid ${C.line}`,
              }}
              data-testid="btn-save-document-only-from-expense"
            >
              Document seul (sans dépense)
            </button>
          )}
          <p className="text-[11px] mt-2 text-center" style={{ color: C.muted }}>
            L’écriture proposée reste un brouillon — jamais comptabilisée en P0. Un document peut rester
            sans dépense.
          </p>
          </>
          )}
        </Sheet>

        <Sheet open={sheetRdv} onClose={() => setSheetRdv(false)} titre="Prendre rendez-vous">
          <div className="space-y-5">
            <div>
              <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                Comment ?
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setModeRdv("telephone")}
                  aria-pressed={modeRdv === "telephone"}
                  className="flex-1 rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-1.5"
                  style={{
                    background: modeRdv === "telephone" ? C.brand : C.paper,
                    color: modeRdv === "telephone" ? "#fff" : C.ink,
                  }}
                >
                  <Phone size={14} /> Téléphone
                </button>
                <button
                  onClick={() => setModeRdv("visio")}
                  aria-pressed={modeRdv === "visio"}
                  className="flex-1 rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-1.5"
                  style={{
                    background: modeRdv === "visio" ? C.brand : C.paper,
                    color: modeRdv === "visio" ? "#fff" : C.ink,
                  }}
                >
                  <Video size={14} /> Visio
                </button>
              </div>
            </div>

            <div>
              <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                Quand ?
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {groupesRdv.map(([date, cs]) => (
                  <div key={date}>
                    <div className="text-xs font-medium mb-1.5 capitalize" style={{ color: C.ink }}>
                      {jourLong(date)}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {cs.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => setCreneauChoisi(c)}
                          aria-pressed={creneauChoisi?.id === c.id}
                          className="rounded-full px-3 py-1.5 text-sm"
                          style={{
                            background: creneauChoisi?.id === c.id ? C.brand : C.surface,
                            color: creneauChoisi?.id === c.id ? "#fff" : C.ink,
                            border: `1px solid ${creneauChoisi?.id === c.id ? C.brand : C.line}`,
                          }}
                        >
                          {c.heure}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={confirmerRdv}
              disabled={!creneauChoisi}
              className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
              style={{
                background: creneauChoisi ? C.brand : C.line,
                color: creneauChoisi ? "#fff" : C.muted,
              }}
            >
              <Calendar size={16} /> Confirmer le rendez-vous
            </button>

            {rdv && (
              <button onClick={annulerRdv} className="w-full text-center text-sm" style={{ color: C.alert }}>
                Annuler le rendez-vous
              </button>
            )}
          </div>
        </Sheet>

        {toast && (
          <div
            className="nt-toast fixed left-4 right-4 md:left-auto md:right-8 md:w-80 rounded-2xl px-4 py-3.5 flex items-center gap-3 z-50"
            style={{ bottom: 84, background: C.brand, color: C.onBrand }}
            role="status"
          >
            <Check size={16} style={{ color: C.marker }} />
            <span className="text-sm">{toast}</span>
          </div>
        )}

        {sheetPlans && (
          <PlansSheet
            plan={planEffectif}
            chosenPlan={billingChoice.chosenPlan}
            statusDetail={billingUi.detail}
            statusNextStep={billingUi.nextStep}
            persistence={persistence}
            onClose={() => setSheetPlans(false)}
            onChoose={async (p) => {
              const planId = normalizePlan(p);
              if (!canPersistPlanChoice(planId)) return;

              if (!persistence) {
                await persistBillingChoice({
                  chosenPlan: planId,
                  choiceStatus: "selected",
                });
                setSheetPlans(false);
                setToast(
                  planId === "essentiel"
                    ? "Formule Essentiel sélectionnée (aperçu local)"
                    : `Formule ${PLANS[planId]?.nom || planId} sélectionnée (aperçu local — pas un abonnement payé)`
                );
                return;
              }

              // Persistance : enregistrer le choix sans forger plan/plan_source (anti self-upgrade).
              if (planId === "essentiel") {
                await persistBillingChoice({
                  chosenPlan: "essentiel",
                  choiceStatus: "selected",
                  lastPaymentStatus: null,
                });
                setSheetPlans(false);
                setToast("Choix enregistré : Essentiel. Les droits payants restent ceux confirmés par paiement.");
                return;
              }

              if (!canActivatePaidPlan(planId, true)) {
                await persistBillingChoice({
                  chosenPlan: planId,
                  choiceStatus: "selected",
                });
                setSheetPlans(false);
                setToast(
                  `Choix enregistré : ${PLANS[planId]?.nom || planId}. Mollie à configurer — aucun droit Premium/Pro sans paiement confirmé.`
                );
                return;
              }

              await persistBillingChoice({
                chosenPlan: planId,
                choiceStatus: "checkout_pending",
              });
              const checkout = await startPremiumCheckout(window.location.origin, planId);
              if (checkout.blocked) {
                await persistBillingChoice({
                  chosenPlan: planId,
                  choiceStatus: "selected",
                });
                setToast(checkout.reason || "Paiement indisponible — choix conservé, droits inchangés.");
                setSheetPlans(false);
                return;
              }
              if (checkout.checkoutUrl) {
                await persistBillingChoice({
                  chosenPlan: planId,
                  choiceStatus: "awaiting_webhook",
                  lastPaymentId: checkout.paymentId || null,
                });
                window.location.href = checkout.checkoutUrl;
                return;
              }
              setSheetPlans(false);
              setToast(
                `Choix enregistré : ${PLANS[planId]?.nom || planId}. Activation uniquement après confirmation Mollie.`
              );
            }}
          />
        )}
        <SimulationV1Sheet
          open={sheetSimulation}
          onClose={() => setSheetSimulation(false)}
          baseScenario={{
            revenue: chiffres.analysis?.annual?.revenue ?? 60000,
            expenses: chiffres.analysis?.annual?.expenses ?? 12000,
            taxpayerType: "independant",
          }}
        />
    </>
  );
}

/* ---------------------------- écran : profil simplifié -------------------- */

function Simplifie({
  profilType = "simplifie",
  sousProfil,
  onChangerProfil,
  onDeconnecter,
  comptable,
  prenom,
  nombreBiens = 0,
  onboardingTax = null,
  persistence = false,
  userId = null,
  workspaceBoot = null,
  onOpenThemeSettings = null,
  themeLabelText = null,
}) {
  const prenomAffiche = prenom || "Toi";
  const cleProfil =
    sousProfil ||
    (profilType === "particulier" || profilType === "proprietaire" ? "particulier" : "ouvrier");
  const profil = PROFILS_SIMPLIFIES[cleProfil] || PROFILS_SIMPLIFIES.particulier;
  const profilFiscal = useMemo(
    () =>
      profileFromOnboarding({
        profil: profilType === "particulier" || profilType === "proprietaire" ? "particulier" : "simplifie",
        sousProfil: cleProfil,
        nombreBiens,
      }),
    [profilType, cleProfil, nombreBiens]
  );
  const taxState = useMemo(
    () =>
      buildTaxProfileState(
        onboardingTax || {
          profilType,
          sousProfil: cleProfil,
          nombreBiens,
          primarySituation:
            profilType === "proprietaire"
              ? "immobilier"
              : profilType === "particulier"
                ? "particulier"
                : undefined,
        },
        profilFiscal
      ),
    [onboardingTax, profilType, cleProfil, nombreBiens, profilFiscal]
  );
  const [serverPlan, setServerPlan] = useState(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState(null);
  const [billingChoice, setBillingChoice] = useState(() =>
    reconcileChoiceWithActive(
      workspaceBoot?.billingChoice || readBillingChoice(workspaceBoot?.preferences),
      workspaceBoot?.plan || "essentiel",
      null
    )
  );
  const planEffectif = persistence
    ? effectivePlanWithServer(
        {
          plan: workspaceBoot?.plan || "essentiel",
          plan_source: workspaceBoot?.planSource || "default",
          subscription_status: subscriptionStatus,
        },
        serverPlan
      )
    : normalizePlan(billingChoice.chosenPlan);
  const billingUi = billingStatusCopy({
    activePlan: planEffectif,
    choice: billingChoice,
    persistence,
    mollieReady: persistence && isMollieConfigured(),
    planSource: serverPlan?.source || workspaceBoot?.planSource || "default",
  });
  const [sheetPlans, setSheetPlans] = useState(false);
  const [section, setSection] = useState("home");
  const [biens, setBiens] = useState(() => biensFromPreferences(workspaceBoot?.preferences));

  const persistBillingChoice = async (nextChoice) => {
    const normalized = buildBillingChoice(nextChoice);
    setBillingChoice(normalized);
    if (!persistence || !userId) return;
    const prev =
      workspaceBoot?.preferences && typeof workspaceBoot.preferences === "object"
        ? workspaceBoot.preferences
        : {};
    try {
      await upsertProfile(userId, { preferences: { ...prev, billing: normalized } });
    } catch (err) {
      setToast(err?.message || "Impossible d'enregistrer le choix d'abonnement");
    }
  };

  useEffect(() => {
    if (!persistence || !userId) return;
    let cancelled = false;
    Promise.all([fetchEffectivePlanServer(userId), fetchLatestBillingState(userId)])
      .then(([sp, billing]) => {
        if (cancelled) return;
        setServerPlan(sp);
        setSubscriptionStatus(billing.subscriptionStatus || sp?.subscription_status || null);
        setBillingChoice((prev) =>
          reconcileChoiceWithActive(
            {
              ...prev,
              lastPaymentId: billing.lastPaymentId || prev.lastPaymentId,
              lastPaymentStatus: billing.lastPaymentStatus || prev.lastPaymentStatus,
            },
            sp?.server ? sp.plan : workspaceBoot?.plan || "essentiel",
            billing.subscriptionStatus || sp?.subscription_status,
            { planSource: sp?.source || workspaceBoot?.planSource || "default" }
          )
        );
      })
      .catch(() => {
        if (!cancelled) setServerPlan(null);
      });
    return () => {
      cancelled = true;
    };
  }, [persistence, userId]);
  const immoSummary = useMemo(() => summarizeRealEstate(biens), [biens]);
  const docsTemplate = useMemo(() => {
    const base = [...profil.docs, ...DOCS_COMMUNS.map((d) => ({
      ...d,
      conditional: d.id === "commun-2" || d.id === "commun-3" ? true : d.conditional,
    }))];
    const showBail = nombreBiens > 0 || profilType === "proprietaire" || biens.length > 0;
    const docsBiens = showBail
      ? DOCS_BAILLEUR.filter((d) => d.id !== "bail-1").map((d) => ({
          ...d,
          conditional: !d.obligatoire,
        }))
      : [];
    return [...base, ...docsBiens].map((d) => ({ ...d, statut: "à fournir" }));
  }, [cleProfil, nombreBiens, profilType, biens.length]);
  const docsInit = useMemo(
    () => mergeChecklistWithPersisted(docsTemplate, workspaceBoot?.documents || []),
    [docsTemplate, workspaceBoot?.documents]
  );
  const [docs, setDocs] = useState(docsInit);
  useEffect(() => {
    setDocs(docsInit);
  }, [docsInit]);

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    void syncDocuments(userId, docs, { onPhase: reportEntityPhase });
  }, [docs, persistence, userId]);
  const simplifieNav = useMemo(() => resolveSimplifieSections(taxState), [taxState]);
  const expectImmo =
    simplifieNav.sections.immo ||
    nombreBiens > 0 ||
    profilType === "proprietaire" ||
    taxState.modules.ippImmobilier;
  const homeModel = useMemo(
    () =>
      buildParticulierHomeModel({
        taxState,
        prenom: prenomAffiche,
        profilLabel: workspaceSituationLabel(taxState, Math.max(nombreBiens, biens.length)),
        nombreBiens: Math.max(nombreBiens, biens.length),
        docs,
        immoSummary,
        expectImmo,
        hasRevenueInput: false,
        taxConfidence: "MISSING_INFORMATION",
      }),
    [taxState, prenomAffiche, nombreBiens, biens.length, docs, immoSummary, expectImmo]
  );

  useDebouncedEffect(() => {
    if (!persistence || !userId) return;
    // Minimal patch — server upsertProfile merges into current preferences.
    void upsertProfile(userId, { preferences: buildBiensClientsPrefsPatch({ biens }) });
  }, [biens, persistence, userId]);
  const [toast, setToast] = useState(null);
  const [sheetDoc, setSheetDoc] = useState(null);
  const [scanEtat, setScanEtat] = useState("choix");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [sheetAssistant, setSheetAssistant] = useState(false);
  const champPhotoSimplifie = useRef(null);
  const champPdfSimplifie = useRef(null);
  /** @type {React.MutableRefObject<any>} */
  const pendingChecklistDocRef = useRef(null);

  // Prise de rendez-vous — seulement pertinent si personne d'autre ne gère déjà le dossier.
  const creneaux = useMemo(() => genererCreneaux(), []);
  const groupes = useMemo(() => {
    const map = new Map();
    creneaux.forEach((c) => {
      if (!map.has(c.date)) map.set(c.date, []);
      map.get(c.date).push(c);
    });
    return Array.from(map.entries());
  }, [creneaux]);
  const [sheetRdv, setSheetRdv] = useState(false);
  const [mode, setMode] = useState("telephone");
  const [creneauChoisi, setCreneauChoisi] = useState(null);
  const [rdv, setRdv] = useState(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const obligatoires = docs.filter((d) => d.obligatoire);
  const obligatoiresPrets = obligatoires.filter((d) => d.statut !== "à fournir").length;
  const tousPrets = obligatoiresPrets === obligatoires.length;

  const ouvrirScan = (doc) => {
    pendingChecklistDocRef.current = doc;
    setSheetDoc(doc);
    setScanEtat("choix");
  };

  const attacherFichierChecklist = async (fichier) => {
    const target = pendingChecklistDocRef.current || sheetDoc;
    if (!target) {
      setToast("Aucun document sélectionné.");
      return;
    }
    setUploadBusy(true);
    setScanEtat("lecture");
    let storagePath = null;
    try {
      if (persistence && userId) {
        const up = await uploadDocumentOriginal(userId, String(target.id), fichier, {
          fileName: fichier.name,
        });
        storagePath = up.path;
      }
      const next = docs.map((d) =>
        d.id === target.id
          ? {
              ...d,
              statut: "ajouté",
              storagePath,
              fileName: fichier.name,
              date: new Date().toISOString().slice(0, 10),
              source: DOCUMENT_SOURCE.MANUAL,
              documentOnly: true,
              linkedExpenseId: null,
            }
          : d
      );
      setDocs(next);
      setToast(
        storagePath
          ? `${target.nom} enregistré (fichier conservé). Pas encore validé fiscalement.`
          : persistence
            ? `${target.nom} marqué ajouté — upload serveur indisponible.`
            : `${target.nom} marqué ajouté localement (reconnecte pour persister le fichier).`
      );
      setSheetDoc(null);
      pendingChecklistDocRef.current = null;
    } catch (err) {
      setScanEtat("choix");
      setToast(describeCaptureError(err) || "Échec de l'import du document.");
    } finally {
      setUploadBusy(false);
    }
  };

  const capturerPhotoChecklist = async () => {
    try {
      const native = await capturePhotoNative();
      if (native) {
        await attacherFichierChecklist(native);
        return;
      }
      triggerFileInput(champPhotoSimplifie.current);
    } catch (err) {
      setToast(describeCaptureError(err));
    }
  };

  const importerFichierChecklist = () => {
    try {
      triggerFileInput(champPdfSimplifie.current);
    } catch (err) {
      setToast(describeCaptureError(err));
    }
  };

  const fichierChecklistChoisi = (e) => {
    try {
      const fichier = fileFromInputEvent(e);
      void attacherFichierChecklist(fichier);
    } catch (err) {
      setToast(describeCaptureError(err));
    }
  };

  const marquerSansFichier = (statut) => {
    if (!sheetDoc) return;
    setDocs(docs.map((d) => (d.id === sheetDoc.id ? { ...d, statut } : d)));
    setToast(
      statut === "ajouté"
        ? `${sheetDoc.nom} marqué « Ajouté » sans fichier — ajoute une photo ou un PDF pour le conserver.`
        : `${sheetDoc.nom} marqué « À vérifier ».`
    );
    setSheetDoc(null);
  };

  const goSection = (target) => {
    if (target === "ai") {
      setSection("ai");
      setSheetAssistant(true);
      return;
    }
    if (target === "immo" && !simplifieNav.sections.immo && !expectImmo) {
      setSection("home");
      return;
    }
    setSection(target || "home");
  };

  const envoyerDossier = () => {
    setToast(
      comptable?.type === "autre"
        ? `Dossier complet. L'envoi depuis jovatax arrive bientôt : transmets tes documents à ${comptable.nom || comptable.email}.`
        : "Dossier complet. L'envoi depuis jovatax arrive bientôt : transmets tes documents à ton comptable."
    );
  };

  const ouvrirRdv = () => {
    setMode(rdv?.mode || "telephone");
    setCreneauChoisi(rdv ? creneaux.find((c) => c.id === rdv.id) || null : null);
    setSheetRdv(true);
  };

  const confirmerRdv = () => {
    if (!creneauChoisi) return;
    setRdv({ ...creneauChoisi, mode });
    setSheetRdv(false);
    setToast(`Créneau noté : ${jourLong(creneauChoisi.date)} à ${creneauChoisi.heure}. La réservation en ligne arrive bientôt : confirme-le avec ton comptable.`);
  };

  const annulerRdv = () => {
    setRdv(null);
    setSheetRdv(false);
    setToast("Rendez-vous annulé");
  };

  return (
    <>
      <main className="px-4 sm:px-6 md:px-10 pt-6 pb-16 max-w-2xl lg:max-w-3xl mx-auto nt-safe-top nt-safe-bottom">
        <div className="flex items-start justify-between gap-3 mb-1 flex-wrap">
          <div>
            <div className="nt-display text-lg md:text-xl" style={{ color: C.ink }}>
              jovatax
            </div>
            <div className="text-xs mt-0.5" style={{ color: C.muted }}>
              {workspaceSituationLabel(taxState, nombreBiens)}
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap justify-end">
            <PlanBadge
              plan={planEffectif}
              onClick={() => setSheetPlans(true)}
              pendingLabel={
                billingChoice.chosenPlan !== planEffectif && billingChoice.chosenPlan !== "essentiel"
                  ? billingUi.detail
                  : null
              }
            />
            {typeof onOpenThemeSettings === "function" && (
              <button
                type="button"
                onClick={onOpenThemeSettings}
                className="text-sm min-h-11"
                style={{ color: C.muted }}
                data-testid="theme-settings-open-simplifie"
              >
                Thème{themeLabelText ? ` (${themeLabelText})` : ""}
              </button>
            )}
            <button type="button" onClick={onChangerProfil} className="text-sm min-h-11" style={{ color: C.muted }}>
              Changer de profil
            </button>
            <button type="button" onClick={onDeconnecter} className="text-sm min-h-11" style={{ color: C.muted }}>
              Se déconnecter
            </button>
          </div>
        </div>

        {section !== "home" && (
          <button
            type="button"
            onClick={() => setSection("home")}
            className="text-sm mb-4 min-h-11"
            style={{ color: C.link }}
          >
            ← Accueil
          </button>
        )}

        {section === "home" && (
          <ParticulierHome
            prenom={prenomAffiche}
            profilLabel={homeModel.situation.title}
            situationHonesty={homeModel.situation.honesty}
            missingItems={homeModel.missing}
            nextAction={
              homeModel.nextAction
                ? {
                    ...homeModel.nextAction,
                    onClick: () => goSection(homeModel.nextAction.target),
                  }
                : null
            }
            immoSummary={immoSummary}
            docsReady={homeModel.docsReady}
            docsTotal={homeModel.docsTotal}
            showImmoShortcut={homeModel.showImmoShortcut}
            onOpenFinances={() => setSection("finances")}
            onOpenImmo={() => setSection("immo")}
            onOpenImpots={() => setSection("impots")}
            onOpenAi={() => goSection("ai")}
            C={C}
            formatMoney={(n) => formatMoney(n).text}
            FiscalBanner={<FiscalSituationBanner state={taxState} />}
          />
        )}

        {section === "finances" && (
          <div data-testid="section-finances">
            <Titre eyebrow="Finances perso">Documents</Titre>
            <p className="text-sm mb-5" style={{ color: C.muted }}>
              Chaque pièce : pourquoi elle sert, si elle est obligatoire ou conditionnelle, et son vrai statut.
              Tu marques « Ajouté » — « Validé » n&apos;apparaît qu&apos;après contrôle réel.
            </p>
            {comptable?.type === "autre" && (
              <Carte className="p-4 mb-5 flex items-center gap-3">
                <div className="rounded-xl p-2 shrink-0" style={{ background: C.paper }}>
                  <Mail size={16} style={{ color: C.ink }} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
                    Comptable : {comptable.nom || "ton comptable"}
                  </div>
                  <div className="text-xs truncate" style={{ color: C.muted }}>
                    {[comptable.email, comptable.telephone].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </Carte>
            )}
            <DocumentsChecklist
              docs={docs}
              onMark={ouvrirScan}
              C={C}
              Carte={Carte}
              Pastille={Pastille}
              summary={{ ready: obligatoiresPrets, total: obligatoires.length, tousPrets }}
            />
            <button
              onClick={envoyerDossier}
              disabled={!tousPrets}
              className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2 min-h-[48px]"
              style={{
                background: tousPrets ? C.brand : C.line,
                color: tousPrets ? "#fff" : C.muted,
              }}
            >
              <Send size={16} /> Préparer le dossier
            </button>
          </div>
        )}

        {section === "immo" && (simplifieNav.sections.immo || expectImmo) && (
          <RealEstatePanel
            biens={biens}
            onChange={setBiens}
            C={C}
            eur={eurSafe}
            Carte={Carte}
            Sheet={Sheet}
            Titre={Titre}
          />
        )}

        {section === "impots" && (
          <div data-testid="section-impots">
            <Titre eyebrow="Impôts">Ta situation fiscale</Titre>
            <p className="text-xs mb-3" style={{ color: C.muted }}>
              Un montant inconnu s&apos;affiche comme « Info manquante », jamais comme 0 €. L&apos;offre Essentiel
              permet déjà de comprendre ta situation de base.
            </p>
            {!taxState.modules.selfEmployedTax && (
              <p className="text-xs mb-4" style={{ color: C.muted }}>
                {computeNetDisponible({ result: {} }, { selfEmployedModule: false }).disclaimer}
              </p>
            )}
            {simplifieNav.showIndepFiscalPanes && (
              <p className="text-xs mb-3" style={{ color: C.muted }} data-testid="simplifie-cumul-pro-note">
                Activité indépendante complémentaire détectée : les panneaux pro (CA, TVA, charges) sont
                disponibles ici — sans basculer vers le menu Factures complet.
              </p>
            )}
            <SimplifieFiscalHub
              taxState={taxState}
              profilFiscal={profilFiscal}
              plan={planEffectif}
              onUpgrade={() => setSheetPlans(true)}
              onRepondre={() => setSheetAssistant(true)}
              ConseilsFiscaux={ConseilsFiscaux}
              StatutConfiance={StatutConfiance}
              Carte={Carte}
              C={C}
              eur={eurSafe}
              eur0={eur0Safe}
            />
            <PremiumZone
              plan={planEffectif}
              onOuvrirAbonnement={() => setSheetPlans(true)}
              titreBouton="Voir Standard Plus"
              sousTitre="Conversation riche et outils avancés — la compréhension de base reste en Essentiel"
            />
            {comptable?.type !== "autre" && (
              <details className="mt-4 mb-5">
                <summary className="text-sm min-h-11 cursor-pointer" style={{ color: C.muted }}>
                  Prendre rendez-vous (optionnel)
                </summary>
                <Carte className="p-4 mt-2">
                  <div className="text-xs mb-3" style={{ color: C.muted }}>
                    Note un créneau — la réservation en ligne arrive bientôt.
                  </div>
                  <button
                    onClick={ouvrirRdv}
                    className="nt-action w-full rounded-xl py-2.5 text-sm font-medium min-h-[48px]"
                    style={{ background: C.brand, color: C.onBrand }}
                  >
                    Choisir un créneau
                  </button>
                </Carte>
              </details>
            )}
          </div>
        )}

        {section === "ai" && (
          <div data-testid="section-ai">
            <Titre eyebrow="Assistant Jovatax">Pose ta question en langage simple</Titre>
            <p className="text-sm mb-4" style={{ color: C.muted }}>
              Jovatax s&apos;appuie sur ta mémoire enregistrée. Il n&apos;invente pas de résultat fiscal :
              s&apos;il manque une info, il le dit. Les boutons Premium ouvrent de vraies fonctions avancées —
              la compréhension de base reste disponible en Essentiel.
            </p>
            <button
              type="button"
              onClick={() => setSheetAssistant(true)}
              className="nt-action w-full rounded-2xl py-3.5 text-sm font-medium min-h-[48px]"
              style={{ background: C.brand, color: C.onBrand }}
            >
              Ouvrir l&apos;assistant
            </button>
          </div>
        )}
      </main>

      <input
        ref={champPhotoSimplifie}
        type="file"
        accept="image/*"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="simplifie-input-photo"
        style={FILE_INPUT_SAFE_STYLE}
        onChange={fichierChecklistChoisi}
      />
      <input
        ref={champPdfSimplifie}
        type="file"
        accept="image/*,application/pdf,.pdf"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="simplifie-input-file"
        style={FILE_INPUT_SAFE_STYLE}
        onChange={fichierChecklistChoisi}
      />

      <Sheet open={!!sheetDoc} onClose={() => setSheetDoc(null)} titre={sheetDoc?.nom || "Document"}>
        {scanEtat === "lecture" || uploadBusy ? (
          <div className="py-14 flex flex-col items-center gap-3">
            <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
            <div className="text-sm" style={{ color: C.muted }}>
              Enregistrement du document…
            </div>
          </div>
        ) : (
          sheetDoc && (
            <div>
              <div className="rounded-2xl p-5 mb-4" style={{ background: C.paper }}>
                <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
                  Document à joindre
                </div>
                <div className="nt-display text-lg mb-2" style={{ color: C.ink }}>
                  {sheetDoc.nom}
                </div>
                <div className="flex items-center gap-1.5 text-sm" style={{ color: C.mine }}>
                  <Check size={15} /> Photo ou PDF — sans dépense
                </div>
                {sheetDoc.fileName && (
                  <div className="text-xs mt-2 truncate" style={{ color: C.muted }}>
                    Fichier actuel : {sheetDoc.fileName}
                  </div>
                )}
              </div>
              <p className="text-sm mb-4" style={{ color: C.muted }}>
                Ajoute une photo ou un PDF. Le fichier est conservé dans tes documents — ce n&apos;est pas une
                validation fiscale.
              </p>
              <button
                type="button"
                onClick={() => void capturerPhotoChecklist()}
                className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2 mb-2"
                style={{ background: C.brand, color: C.onBrand }}
                data-testid="simplifie-capture-photo"
              >
                <Camera size={16} /> Prendre une photo
              </button>
              <button
                type="button"
                onClick={importerFichierChecklist}
                className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2 mb-2"
                style={{ background: C.surface, color: C.ink, border: `1px solid ${C.line}` }}
                data-testid="simplifie-import-file"
              >
                <Upload size={16} /> Importer image ou PDF
              </button>
              <button
                type="button"
                onClick={() => marquerSansFichier("ajouté")}
                className="nt-action w-full rounded-2xl py-3 mt-1 text-sm font-medium min-h-[48px]"
                style={{ background: C.paper, color: C.ink }}
              >
                Marquer ajouté sans fichier
              </button>
              <button
                type="button"
                onClick={() => marquerSansFichier("à vérifier")}
                className="nt-action w-full rounded-2xl py-3 mt-2 text-sm font-medium min-h-[48px]"
                style={{ background: C.paper, color: C.muted }}
              >
                Marquer à vérifier
              </button>
            </div>
          )
        )}
      </Sheet>

      <Sheet open={sheetRdv} onClose={() => setSheetRdv(false)} titre="Prendre rendez-vous">
        <div className="space-y-5">
          <div>
            <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
              Comment ?
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setMode("telephone")}
                aria-pressed={mode === "telephone"}
                className="flex-1 rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-1.5"
                style={{
                  background: mode === "telephone" ? C.brand : C.paper,
                  color: mode === "telephone" ? "#fff" : C.ink,
                }}
              >
                <Phone size={14} /> Téléphone
              </button>
              <button
                onClick={() => setMode("visio")}
                aria-pressed={mode === "visio"}
                className="flex-1 rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-1.5"
                style={{
                  background: mode === "visio" ? C.brand : C.paper,
                  color: mode === "visio" ? "#fff" : C.ink,
                }}
              >
                <Video size={14} /> Visio
              </button>
            </div>
          </div>

          <div>
            <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
              Quand ?
            </div>
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {groupes.map(([date, cs]) => (
                <div key={date}>
                  <div className="text-xs font-medium mb-1.5 capitalize" style={{ color: C.ink }}>
                    {jourLong(date)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {cs.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => setCreneauChoisi(c)}
                        aria-pressed={creneauChoisi?.id === c.id}
                        className="rounded-full px-3 py-1.5 text-sm"
                        style={{
                          background: creneauChoisi?.id === c.id ? C.brand : C.surface,
                          color: creneauChoisi?.id === c.id ? "#fff" : C.ink,
                          border: `1px solid ${creneauChoisi?.id === c.id ? C.brand : C.line}`,
                        }}
                      >
                        {c.heure}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={confirmerRdv}
            disabled={!creneauChoisi}
            className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
            style={{
              background: creneauChoisi ? C.brand : C.line,
              color: creneauChoisi ? "#fff" : C.muted,
            }}
          >
            <Calendar size={16} /> Confirmer le rendez-vous
          </button>

          {rdv && (
            <button onClick={annulerRdv} className="w-full text-center text-sm" style={{ color: C.alert }}>
              Annuler le rendez-vous
            </button>
          )}
        </div>
      </Sheet>

      <Sheet open={sheetAssistant} onClose={() => setSheetAssistant(false)} titre="Assistant">
        <Assistant
          plan={planEffectif}
          profil={profilFiscal}
          factures={[]}
          depenses={[]}
          documentCourant={null}
          onProfil={() => {}}
          onRelancer={() => {}}
          onUpgrade={() => {
            setSheetAssistant(false);
            setSheetPlans(true);
          }}
          primarySituation={taxState.primarySituation}
          modules={taxState.modules}
          secondarySituations={taxState.secondarySituations}
          nombreBiens={nombreBiens}
          onOpenModule={() => setSheetAssistant(false)}
        />
      </Sheet>

      {toast && (
        <div
          className="nt-toast fixed left-4 right-4 md:left-auto md:right-8 md:w-80 rounded-2xl px-4 py-3.5 flex items-center gap-3 z-50"
          style={{ bottom: 24, background: C.brand, color: C.onBrand }}
          role="status"
        >
          <Check size={16} style={{ color: C.marker }} />
          <span className="text-sm">{toast}</span>
        </div>
      )}

      {sheetPlans && (
        <PlansSheet
          plan={planEffectif}
          chosenPlan={billingChoice.chosenPlan}
          statusDetail={billingUi.detail}
          statusNextStep={billingUi.nextStep}
          persistence={persistence}
          onClose={() => setSheetPlans(false)}
          onChoose={async (p) => {
            const planId = normalizePlan(p);
            if (!canPersistPlanChoice(planId)) return;
            if (!persistence) {
              await persistBillingChoice({ chosenPlan: planId, choiceStatus: "selected" });
              setSheetPlans(false);
              setToast(
                planId === "essentiel"
                  ? "Formule Essentiel sélectionnée (aperçu local)"
                  : `Formule ${PLANS[planId].nom} sélectionnée (aperçu local — pas un abonnement payé)`
              );
              return;
            }
            if (planId === "essentiel") {
              await persistBillingChoice({
                chosenPlan: "essentiel",
                choiceStatus: "selected",
                lastPaymentStatus: null,
              });
              setSheetPlans(false);
              setToast("Choix enregistré : Essentiel.");
              return;
            }
            if (!canActivatePaidPlan(planId, true)) {
              await persistBillingChoice({ chosenPlan: planId, choiceStatus: "selected" });
              setSheetPlans(false);
              setToast(
                `Choix enregistré : ${PLANS[planId].nom}. Mollie à configurer — aucun droit payant sans paiement confirmé.`
              );
              return;
            }
            await persistBillingChoice({ chosenPlan: planId, choiceStatus: "checkout_pending" });
            const checkout = await startPremiumCheckout(window.location.origin, planId);
            if (checkout.blocked) {
              await persistBillingChoice({ chosenPlan: planId, choiceStatus: "selected" });
              setToast(checkout.reason || "Paiement indisponible — choix conservé.");
              setSheetPlans(false);
              return;
            }
            if (checkout.checkoutUrl) {
              await persistBillingChoice({
                chosenPlan: planId,
                choiceStatus: "awaiting_webhook",
                lastPaymentId: checkout.paymentId || null,
              });
              window.location.href = checkout.checkoutUrl;
              return;
            }
            setSheetPlans(false);
            setToast(`Choix enregistré : ${PLANS[planId].nom}. Activation après confirmation Mollie.`);
          }}
        />
      )}
    </>
  );
}

/* ---------------------------- section : biens immobiliers ------------------ */

function MentionsLegales({ open, onClose }) {
  const legalStatus = testerFacingLegalStatus(CGU_STATUS);
  return (
    <Sheet open={open} onClose={onClose} titre="Mentions légales">
      <div className="space-y-3 text-sm leading-relaxed" style={{ color: C.l1 }}>
        {legalStatus ? (
          <p className="font-medium" style={{ color: C.alert }}>
            {legalStatus} — documents distincts, non définitifs.
          </p>
        ) : (
          <p className="font-medium" style={{ color: C.muted }}>
            Documents légaux de la bêta — CGU, confidentialité et NDA.
          </p>
        )}
        <p>
          <strong>CGU</strong> v{CGU_VERSION} (date projetée {CGU_EFFECTIVE_DATE}) —{" "}
          <a href="/legal/conditions-generales-jovatax.md" target="_blank" rel="noreferrer" className="underline">
            conditions générales
          </a>
        </p>
        <p>
          <strong>Politique de confidentialité</strong> v{PRIVACY_DOC_VERSION} (RGPD) —{" "}
          <a href="/legal/privacy-policy-jovatax.md" target="_blank" rel="noreferrer" className="underline">
            lire
          </a>
          . Paramètres → Confidentialité dans l’app une fois connecté.
        </p>
        <p>
          <strong>NDA bêta privée</strong> v{BETA_NDA_VERSION} —{" "}
          <a href="/legal/accord-confidentialite-beta-jovatax.md" target="_blank" rel="noreferrer" className="underline">
            accord de confidentialité
          </a>
          . Ne remplace ni les CGU ni la Privacy.
        </p>
        <p>
          <strong>Preuve d’acceptation</strong> — versions et horodatages enregistrés à l’inscription ; ré-acceptation si une nouvelle version est publiée.
        </p>
        <p>Prestataire technique : Supabase (UE à confirmer). Mollie si paiement activé. Banque PSD2 : À VENIR.</p>
      </div>
    </Sheet>
  );
}

/* ---------------------------- application -------------------------- */

export default function App() {
  const { user, ready, persistence, signOut } = useAuth();
  const [etape, setEtape] = useState(null);
  const [utilisateur, setUtilisateur] = useState(null);
  const [profilType, setProfilType] = useState(null);
  const [sousProfil, setSousProfil] = useState(null);
  const [nombreBiens, setNombreBiens] = useState(0);
  const [revenueFlags, setRevenueFlags] = useState({});
  const [secondarySituations, setSecondarySituations] = useState([]);
  const [comptable, setComptable] = useState(null);
  const [isIndependent, setIsIndependent] = useState(null);
  const [independentRegime, setIndependentRegime] = useState(null);
  const [legalStructure, setLegalStructure] = useState(null);
  const [entityIdentity, setEntityIdentity] = useState(null);
  const [proSituation, setProSituation] = useState(null);
  const [workspaceBoot, setWorkspaceBoot] = useState(null);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState(null);
  const [betaIsAdmin, setBetaIsAdmin] = useState(false);
  /** @type {[null | "green" | "white", function]} */
  const [appTheme, setAppTheme] = useState(null);
  const [themeReady, setThemeReady] = useState(false);
  const [themeSettingsOpen, setThemeSettingsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAppTheme().then((stored) => {
      if (cancelled) return;
      const effective = stored || DEFAULT_APP_THEME;
      syncAppColors(effective);
      applyDocumentTheme(effective);
      setAppTheme(stored); // null = premier choix à faire
      setThemeReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commitAppTheme = async (id) => {
    const next = await saveAppTheme(id);
    syncAppColors(next);
    setAppTheme(next);
    setThemeSettingsOpen(false);
  };

  const progressiveAnswers = () => ({
    isIndependent,
    independentRegime,
    legalStructure,
    entityIdentity,
    proSituation,
    profilType,
    sousProfil,
    nombreBiens,
    revenueFlags,
    secondarySituations,
    flowVersion: 2,
  });

  const applyDerivedToState = (derived) => {
    setProfilType(derived.profilType ?? null);
    setSousProfil(derived.sousProfil ?? null);
    setNombreBiens(derived.nombreBiens ?? 0);
    setRevenueFlags(derived.revenueFlags || {});
    setSecondarySituations(derived.secondarySituations || []);
    if (derived.isIndependent != null) setIsIndependent(derived.isIndependent);
    if (derived.independentRegime != null) setIndependentRegime(derived.independentRegime);
    if (derived.legalStructure != null) setLegalStructure(derived.legalStructure);
    if (derived.entityIdentity !== undefined) setEntityIdentity(derived.entityIdentity);
    if (derived.proSituation != null) setProSituation(derived.proSituation);
  };

  const persistOnboarding = async (patch) => {
    if (!persistence || !user?.id) return;
    const merged = {
      complete: patch.complete ?? workspaceBoot?.onboarding?.complete,
      profilType: patch.profilType ?? profilType,
      sousProfil: patch.sousProfil ?? sousProfil,
      nombreBiens: patch.nombreBiens ?? nombreBiens,
      revenueFlags: patch.revenueFlags ?? revenueFlags,
      secondarySituations: patch.secondarySituations ?? secondarySituations,
      primarySituation: patch.primarySituation,
      taxYear: patch.taxYear,
      step: patch.step,
      flowVersion: patch.flowVersion ?? 2,
      isIndependent: patch.isIndependent ?? isIndependent,
      independentRegime: patch.independentRegime ?? independentRegime,
      legalStructure: patch.legalStructure ?? legalStructure,
      entityIdentity: patch.entityIdentity !== undefined ? patch.entityIdentity : entityIdentity,
      proSituation: patch.proSituation ?? proSituation,
    };
    const onboarding = normalizeOnboardingTax(merged);
    await upsertProfile(user.id, {
      displayName: user.nom,
      onboarding,
      comptable: patch.comptable ?? comptable,
    });
    setWorkspaceBoot((prev) => (prev ? { ...prev, onboarding } : prev));
  };

  const hydrateFromOnboarding = (ob, wsComptable) => {
    setProfilType(ob.profilType || null);
    setSousProfil(ob.sousProfil || null);
    setNombreBiens(ob.nombreBiens ?? 0);
    setRevenueFlags(ob.revenueFlags || {});
    setSecondarySituations(ob.secondarySituations || []);
    setIsIndependent(ob.isIndependent ?? null);
    setIndependentRegime(ob.independentRegime ?? null);
    setLegalStructure(ob.legalStructure ?? null);
    setEntityIdentity(ob.entityIdentity ?? null);
    setProSituation(ob.proSituation ?? null);
    if (wsComptable !== undefined) setComptable(wsComptable);
  };

  useEffect(() => {
    if (!ready) return;
    if (persistence && !user) {
      setEtape("auth");
      setUtilisateur(null);
      setWorkspaceBoot(null);
      setWorkspaceReady(true);
      return;
    }
    if (persistence && user) {
      setUtilisateur(user);
      setWorkspaceReady(false);
      loadWorkspace(user.id)
        .then(async (ws) => {
          setWorkspaceBoot(ws);
          const ob = ws.onboarding || {};
          if (ob.profilType || ob.isIndependent != null || ob.flowVersion === 2) {
            hydrateFromOnboarding(ob, ws.comptable);
          }
          // Continuité : touch lastActiveAt seulement (ne pas marquer What’s New vu).
          const prevPrefs =
            ws.preferences && typeof ws.preferences === "object" ? ws.preferences : {};
          void upsertProfile(user.id, {
            preferences: patchWhatsNewPrefs(prevPrefs, { touchActive: true }),
          });
          if (ob.complete && ob.profilType) {
            setEtape(workspaceEtapeFromOnboarding(ob));
          } else {
            await upsertProfile(user.id, { displayName: user.nom, onboarding: ob });
            setEtape(resumeProgressiveEtape(ob));
          }
        })
        .catch(() => setEtape("indep"))
        .finally(() => setWorkspaceReady(true));
      return;
    }
    setEtape("indep");
    setWorkspaceReady(true);
  }, [ready, persistence, user]);

  useEffect(() => {
    if (!persistence || !user?.id) {
      setBetaIsAdmin(false);
      return;
    }
    fetchBetaMember(user.id)
      .then((m) => setBetaIsAdmin(!!m && m.role === "admin"))
      .catch(() => setBetaIsAdmin(false));
  }, [persistence, user?.id]);

  const seConnecter = (u) => {
    setUtilisateur(u);
    setEtape("indep");
  };

  /** Legacy 4-cartes — uniquement si reprise step=profil */
  const choisirProfil = (type) => {
    setProfilType(type);
    if (type === "particulier") {
      setSousProfil("particulier");
      setEtape("logement");
      void persistOnboarding({
        profilType: type,
        sousProfil: "particulier",
        primarySituation: "particulier",
        step: "logement",
        flowVersion: 1,
      });
      return;
    }
    if (type === "proprietaire") {
      setSousProfil("particulier");
      setEtape("logement");
      void persistOnboarding({
        profilType: type,
        sousProfil: "particulier",
        primarySituation: "immobilier",
        step: "logement",
        flowVersion: 1,
      });
      return;
    }
    if (type === "multi") {
      setEtape("sousProfil");
      void persistOnboarding({ profilType: type, step: "sousProfil", flowVersion: 1 });
      return;
    }
    if (type === "simplifie") {
      setEtape("sousProfil");
      void persistOnboarding({ profilType: type, step: "sousProfil", flowVersion: 1 });
      return;
    }
    setEtape("logement");
    void persistOnboarding({ profilType: type, step: "logement", flowVersion: 1 });
  };

  const choisirSousProfil = (cle) => {
    setSousProfil(cle);
    setEtape("logement");
    void persistOnboarding({ sousProfil: cle, step: "logement", flowVersion: 1 });
  };

  const persistProgressivePatch = (answersPatch, step) => {
    const merged = { ...progressiveAnswers(), ...answersPatch, step, flowVersion: 2 };
    const derived = deriveLegacyOnboarding(merged);
    applyDerivedToState(derived);
    void persistOnboarding({ ...derived, step });
    return derived;
  };

  const choisirIndep = (yes) => {
    const next = nextProgressiveStep("indep", { isIndependent: yes });
    setIsIndependent(yes);
    if (!yes) {
      setIndependentRegime(null);
      setLegalStructure(null);
      setEntityIdentity(null);
    } else {
      setProSituation(null);
    }
    persistProgressivePatch(
      {
        isIndependent: yes,
        independentRegime: yes ? independentRegime : null,
        legalStructure: yes ? legalStructure : null,
        entityIdentity: yes ? entityIdentity : null,
        proSituation: yes ? null : proSituation,
        profilType: null,
        sousProfil: null,
        primarySituation: undefined,
      },
      next
    );
    setEtape(next);
  };

  const choisirRegime = (regime) => {
    const next = nextProgressiveStep("regime", { independentRegime: regime });
    setIndependentRegime(regime);
    persistProgressivePatch({ isIndependent: true, independentRegime: regime }, next);
    setEtape(next);
  };

  const choisirStructure = (structure) => {
    const next = nextProgressiveStep("structure", { legalStructure: structure });
    setLegalStructure(structure);
    persistProgressivePatch({ isIndependent: true, legalStructure: structure }, next);
    setEtape(next);
  };

  const choisirEntityIdentity = (identity) => {
    const next = nextProgressiveStep("entityIdentity", {});
    setEntityIdentity(identity);
    persistProgressivePatch({ isIndependent: true, entityIdentity: identity }, next);
    setEtape(next);
  };

  const choisirProSituation = (id) => {
    const next = nextProgressiveStep("proSituation", { proSituation: id });
    setProSituation(id);
    persistProgressivePatch({ isIndependent: false, proSituation: id }, next);
    setEtape(next);
  };

  const choisirLogement = (n) => {
    setNombreBiens(n);
    // Legacy propriétaire / particulier skips
    if (isIndependent == null && (profilType === "proprietaire" || (profilType === "particulier" && n === 0))) {
      if (profilType === "proprietaire") {
        setEtape("comptable");
        void persistOnboarding({
          nombreBiens: n,
          primarySituation: "immobilier",
          revenueFlags: { ...revenueFlags, immobilier: n > 0 },
          step: "comptable",
          flowVersion: 1,
        });
        return;
      }
      setEtape("comptable");
      void persistOnboarding({ nombreBiens: 0, step: "comptable", flowVersion: 1 });
      return;
    }
    if (isIndependent == null && profilType) {
      // Legacy path → revenus accessoires
      setEtape("revenusAccessoires");
      void persistOnboarding({ nombreBiens: n, step: "revenusAccessoires", flowVersion: 1 });
      return;
    }
    const answers = { ...progressiveAnswers(), nombreBiens: n };
    const next = nextProgressiveStep("logement", answers);
    persistProgressivePatch({ nombreBiens: n }, next);
    setEtape(next);
  };

  const choisirCumuls = ({ revenueFlags: flags, secondarySituations: secondary }) => {
    setRevenueFlags(flags);
    setSecondarySituations(secondary);
    const next = nextProgressiveStep("cumuls", {});
    persistProgressivePatch({ revenueFlags: flags, secondarySituations: secondary }, next);
    setEtape(next);
  };

  const choisirRevenusAccessoires = (flags, secondary) => {
    setRevenueFlags(flags);
    setSecondarySituations(secondary);
    setEtape("comptable");
    void persistOnboarding({
      revenueFlags: flags,
      secondarySituations: secondary,
      step: "comptable",
      flowVersion: 1,
    });
  };

  const retourLogement = () => {
    if (isIndependent != null) {
      const prev = prevProgressiveStep("logement", progressiveAnswers());
      if (prev) setEtape(prev);
      return;
    }
    setEtape(profilType === "simplifie" || profilType === "multi" ? "sousProfil" : "profil");
  };

  const retourRevenusAccessoires = () => {
    setEtape("logement");
  };

  const retourProgressive = (fromStep) => {
    const prev = prevProgressiveStep(fromStep, progressiveAnswers());
    if (prev) setEtape(prev);
  };

  const onboardingTaxMemo = useMemo(
    () =>
      normalizeOnboardingTax(
        deriveLegacyOnboarding({
          profilType,
          sousProfil,
          nombreBiens,
          revenueFlags,
          secondarySituations,
          isIndependent,
          independentRegime,
          legalStructure,
          entityIdentity,
          proSituation,
          flowVersion: isIndependent != null ? 2 : undefined,
        })
      ),
    [
      profilType,
      sousProfil,
      nombreBiens,
      revenueFlags,
      secondarySituations,
      isIndependent,
      independentRegime,
      legalStructure,
      entityIdentity,
      proSituation,
    ]
  );

  const choisirComptable = (c) => {
    setComptable(c);
    const derived = deriveLegacyOnboarding(progressiveAnswers());
    const next = workspaceEtapeFromOnboarding(derived);
    setEtape(next);
    void persistOnboarding({
      ...derived,
      comptable: c,
      complete: true,
      step: "complete",
    });
  };

  const retourComptable = () => {
    if (isIndependent != null) {
      const prev = prevProgressiveStep("comptable", progressiveAnswers());
      if (prev) setEtape(prev);
      return;
    }
    if (profilType === "proprietaire" || (profilType === "particulier" && nombreBiens === 0)) {
      setEtape("logement");
      return;
    }
    setEtape("revenusAccessoires");
  };

  const resetOnboardingLocal = () => {
    setProfilType(null);
    setSousProfil(null);
    setNombreBiens(0);
    setRevenueFlags({});
    setSecondarySituations([]);
    setIsIndependent(null);
    setIndependentRegime(null);
    setLegalStructure(null);
    setEntityIdentity(null);
    setProSituation(null);
    setComptable(null);
  };

  const changerProfil = () => {
    setEtape("indep");
    resetOnboardingLocal();
    if (persistence && user?.id) void upsertProfile(user.id, { onboarding: { complete: false, flowVersion: 2 } });
  };

  const seDeconnecter = async () => {
    if (persistence) await signOut();
    setEtape("auth");
    setUtilisateur(null);
    resetOnboardingLocal();
    setWorkspaceBoot(null);
  };

  if (!ready || !themeReady || (persistence && user && !workspaceReady)) {
    return (
      <Coquille>
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 size={32} className="animate-spin" style={{ color: C.ink }} />
        </div>
      </Coquille>
    );
  }

  const needsFirstThemePick = appTheme == null;
  const themeLabelText = themeLabel(appTheme || DEFAULT_APP_THEME);

  const appBody = (
    <>
      <ThemePicker
        open={needsFirstThemePick || themeSettingsOpen}
        mode={needsFirstThemePick ? "first" : "settings"}
        value={appTheme || DEFAULT_APP_THEME}
        onSelect={(id) => void commitAppTheme(id)}
        onClose={() => setThemeSettingsOpen(false)}
      />
      <BetaModeBar
        onFeedback={() => setFeedbackOpen(true)}
        C={C}
        persistence={!!persistence}
        hasUser={!!user?.id}
      />
      <MentionsLegales open={legalOpen} onClose={() => setLegalOpen(false)} />
      <TesterFeedbackSheet
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        userId={user?.id || null}
        userEmail={user?.email || null}
        pageHint={etape || null}
        isAdmin={!!betaIsAdmin}
        persistence={!!persistence}
        onPlanGrantChanged={() => {
          setFeedbackToast("Pro test bêta mis à jour — rafraîchis la session pour les droits.");
          setTimeout(() => setFeedbackToast(null), 3200);
        }}
        onSubmitted={(_entry, meta) => {
          setFeedbackToast(
            meta?.server
              ? "Feedback envoyé au serveur. Merci !"
              : "Feedback enregistré en local (serveur indisponible)."
          );
          setTimeout(() => setFeedbackToast(null), 2800);
        }}
        Sheet={Sheet}
        C={C}
      />
      {feedbackToast && (
        <div
          className="nt-toast fixed left-4 right-4 md:left-auto md:right-8 md:w-80 rounded-2xl px-4 py-3.5 z-50 text-sm"
          style={{ bottom: 24, background: C.brand, color: C.onBrand }}
          role="status"
        >
          {feedbackToast}
        </div>
      )}
      {etape === "auth" && <Connexion onConnecte={seConnecter} onOpenLegal={() => setLegalOpen(true)} />}
      {/* U1 progressif */}
      {etape === "indep" && (
        <ChoixIndep C={C} Titre={Titre} onChoisir={choisirIndep} onDeconnecter={seDeconnecter} />
      )}
      {etape === "regime" && (
        <ChoixRegime C={C} Titre={Titre} onChoisir={choisirRegime} onRetour={() => retourProgressive("regime")} />
      )}
      {etape === "structure" && (
        <ChoixStructure
          C={C}
          Titre={Titre}
          onChoisir={choisirStructure}
          onRetour={() => retourProgressive("structure")}
        />
      )}
      {etape === "entityIdentity" && (
        <ChoixEntityIdentity
          C={C}
          Titre={Titre}
          initial={entityIdentity}
          onChoisir={choisirEntityIdentity}
          onRetour={() => retourProgressive("entityIdentity")}
        />
      )}
      {etape === "proSituation" && (
        <ChoixProSituation
          C={C}
          Titre={Titre}
          onChoisir={choisirProSituation}
          onRetour={() => retourProgressive("proSituation")}
        />
      )}
      {etape === "cumuls" && (
        <ChoixCumuls
          C={C}
          Titre={Titre}
          answers={progressiveAnswers()}
          onChoisir={choisirCumuls}
          onRetour={() => retourProgressive("cumuls")}
        />
      )}
      {/* Legacy reprise (step=profil / sousProfil / revenusAccessoires) */}
      {etape === "profil" && <ChoixProfil onChoisir={choisirProfil} onDeconnecter={seDeconnecter} />}
      {etape === "sousProfil" && (
        <ChoixSousProfil onChoisir={choisirSousProfil} onRetour={changerProfil} />
      )}
      {etape === "logement" && (
        <ChoixLogement onChoisir={choisirLogement} onRetour={retourLogement} />
      )}
      {etape === "revenusAccessoires" && (
        <ChoixRevenusAccessoires
          onChoisir={choisirRevenusAccessoires}
          onRetour={retourRevenusAccessoires}
        />
      )}
      {etape === "comptable" && (
        <ChoixComptable onChoisir={choisirComptable} onRetour={retourComptable} />
      )}
      {etape === "independant" && (
        <Independant
          onChangerProfil={changerProfil}
          onDeconnecter={seDeconnecter}
          comptable={comptable}
          prenom={utilisateur?.nom || user?.nom}
          nombreBiens={nombreBiens}
          persistence={persistence}
          userId={user?.id || null}
          userEmail={user?.email || null}
          workspaceBoot={workspaceBoot}
          onboardingTax={onboardingTaxMemo}
          betaIsAdmin={!!betaIsAdmin}
          onOpenThemeSettings={() => setThemeSettingsOpen(true)}
          themeLabelText={themeLabelText}
          onCompanyIdentitySave={async (nextEntity) => {
            setEntityIdentity(nextEntity);
            await persistOnboarding({
              entityIdentity: nextEntity,
              complete: true,
              step: "complete",
            });
          }}
        />
      )}
      {etape === "simplifie" && (
        <Simplifie
          profilType={profilType}
          sousProfil={sousProfil}
          onChangerProfil={changerProfil}
          onDeconnecter={seDeconnecter}
          comptable={comptable}
          prenom={utilisateur?.nom}
          nombreBiens={nombreBiens}
          onboardingTax={onboardingTaxMemo}
          persistence={persistence}
          userId={user?.id || null}
          workspaceBoot={workspaceBoot}
          onOpenThemeSettings={() => setThemeSettingsOpen(true)}
          themeLabelText={themeLabelText}
        />
      )}
    </>
  );

  return (
    <UpdateGate>
      <Coquille>
        {persistence && user?.id && etape === "independant" ? (
          <WhatsNewModal
            preferences={workspaceBoot?.preferences}
            enabled={!!workspaceReady}
            onPersistPrefs={(prefs) => {
              void upsertProfile(user.id, { preferences: prefs });
              setWorkspaceBoot((prev) => (prev ? { ...prev, preferences: prefs } : prev));
            }}
          />
        ) : null}
        {persistence && user?.id && etape !== "auth" ? (
          <LegalReacceptGate userId={user.id}>
            <BetaInviteGate userId={user.id}>{appBody}</BetaInviteGate>
          </LegalReacceptGate>
        ) : (
          appBody
        )}
      </Coquille>
    </UpdateGate>
  );
}
