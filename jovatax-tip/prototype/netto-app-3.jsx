import React, { useState, useEffect, useMemo } from "react";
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
} from "lucide-react";

/* ------------------------------------------------------------------ *
 *  netto — prototype
 *  Une app de compta pour indépendants belges.
 *  Thèse : on ne montre jamais un plan comptable. On montre une seule
 *  chose — combien de cet argent est vraiment à toi.
 * ------------------------------------------------------------------ */

const C = {
  paper: "#ECEEF1",
  surface: "#FFFFFF",
  ink: "#14161F",
  line: "#DCE0E6",
  muted: "#6E7480",
  marker: "#F2E14C",
  mine: "#1C7A5B",
  l1: "#3A4657",
  l2: "#55637A",
  l3: "#78879E",
  alert: "#B23A2C",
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
  { id: "F-014", client: "Vanderlinden Coiffure", date: "2026-06-12", echeance: "2026-07-12", ht: 1250, tauxTva: 21, statut: "payée", peppol: true, numeroEntreprise: "BE0456.789.123" },
  { id: "F-015", client: "Studio Marlow", date: "2026-07-02", echeance: "2026-08-01", ht: 2400, tauxTva: 21, statut: "payée", peppol: true, numeroEntreprise: "BE0678.234.901" },
  { id: "F-016", client: "Brasserie De Kroon", date: "2026-07-18", echeance: "2026-08-01", ht: 890, tauxTva: 6, statut: "en retard", peppol: true, numeroEntreprise: "BE0789.345.612" },
  { id: "F-017", client: "Nova Interim", date: "2026-08-03", echeance: "2026-09-02", ht: 1750, tauxTva: 12, statut: "en attente", peppol: true, numeroEntreprise: "BE0890.456.723" },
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
  { id: "X-3", nom: "Déclaration TVA T2", annee: "2026", source: "netto", date: "2026-07-18" },
  { id: "X-4", nom: "Avertissement-extrait de rôle", annee: "2024", source: "SPF Finances", date: "2025-11-09" },
];

const CLIENTS = [
  { nom: "Vanderlinden Coiffure", type: "pro", numeroEntreprise: "BE0456.789.123" },
  { nom: "Studio Marlow", type: "pro", numeroEntreprise: "BE0678.234.901" },
  { nom: "Brasserie De Kroon", type: "pro", numeroEntreprise: "BE0789.345.612" },
  { nom: "Nova Interim", type: "pro", numeroEntreprise: "BE0890.456.723" },
  { nom: "Atelier Sept", type: "particulier" },
];

// Numéro d'entreprise belge : BE + 10 chiffres (format BE0123.456.789, points optionnels).
const numeroEntrepriseValide = (v) => /^BE0\d{3}\.?\d{3}\.?\d{3}$/.test((v || "").trim().toUpperCase());

const TICKETS_SIMULES = [
  { marchand: "Delhaize Shop&Go", note: "Café + eau, réunion", ttc: 11.4, tva: 0.65, deduct: 0.69, categorie: "Repas client" },
  { marchand: "Q-Park Bruxelles", note: "Parking client", ttc: 14.0, tva: 2.43, deduct: 1, categorie: "Déplacement" },
  { marchand: "MediaMarkt", note: "Écran 27 pouces", ttc: 229.99, tva: 39.93, deduct: 1, categorie: "Matériel" },
];

const CASH_DEPART = 4200;
const TAUX_COTIS = 0.205;
const TAUX_IMPOT = 0.3;

const ECHEANCES = [
  { cle: "tva", titre: "Déclaration TVA · T3", date: "2026-10-20" },
  { cle: "cotis", titre: "Cotisations sociales · T3", date: "2026-09-30" },
];

/* -------------------- profils simplifiés (non-indépendants) -------------------- */

const DOCS_COMMUNS = [
  {
    id: "commun-1",
    nom: "Avertissement-extrait de rôle",
    aide: "Ton dernier calcul d'impôt (année précédente), pour comparer.",
    obligatoire: true,
    statutInit: "validé",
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
    label: "Ouvrier / employé",
    sousTitre: "Salaire classique, avec ou sans avantages",
    docs: [
      {
        id: "ouv-1",
        nom: "Fiche fiscale 281.10",
        aide: "Ton employeur te l'envoie en général en février. Elle reprend tout ton salaire de l'année.",
        obligatoire: true,
        statutInit: "envoyé",
      },
      {
        id: "ouv-2",
        nom: "Attestation frais de déplacement",
        aide: "Si tu vas au travail en transports en commun, à vélo, ou en covoiturage organisé.",
        obligatoire: false,
        statutInit: "à fournir",
      },
      {
        id: "ouv-3",
        nom: "Avantages en nature",
        aide: "Voiture de société, GSM ou ordinateur fournis par l'employeur.",
        obligatoire: false,
        statutInit: "à fournir",
      },
    ],
  },
  chomeur: {
    label: "Chômeur + revenu complémentaire",
    sousTitre: "Allocations, avec une activité à côté",
    docs: [
      {
        id: "cho-1",
        nom: "Fiche fiscale 281.13",
        aide: "Envoyée par l'ONEM ou ton organisme de paiement. Elle reprend tes allocations de l'année.",
        obligatoire: true,
        statutInit: "envoyé",
      },
      {
        id: "cho-2",
        nom: "Fiche fiscale du revenu complémentaire",
        aide: "281.10 si tu es salarié à côté, 281.50 si c'est une activité d'indépendant complémentaire.",
        obligatoire: true,
        statutInit: "à fournir",
      },
      {
        id: "cho-3",
        nom: "Formulaire C4",
        aide: "Seulement si tu es sorti du chômage à un moment cette année.",
        obligatoire: false,
        statutInit: "à fournir",
      },
    ],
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
        statutInit: "validé",
      },
      {
        id: "asbl-2",
        nom: "Attestation de volontariat",
        aide: "Si tu reçois des défraiements comme bénévole — souvent non imposables sous un certain plafond.",
        obligatoire: false,
        statutInit: "à fournir",
      },
      {
        id: "asbl-3",
        nom: "Frais réels justifiés",
        aide: "Seulement si tu as choisi de déduire tes frais réels plutôt que le forfait.",
        obligatoire: false,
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
    statutInit: "validé",
  },
  {
    id: "bail-2",
    nom: "Attestations d'intérêts hypothécaires",
    aide: "Une par crédit en cours — ta banque te les envoie chaque année en février.",
    obligatoire: true,
    statutInit: "envoyé",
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

const BIENS_INIT = [
  {
    id: "bien-1",
    nom: "Appartement Ixelles",
    adresse: "Rue de la Paix 12, 1050 Ixelles",
    gestion: "direct",
    loyerMensuel: 950,
    statutLoyer: "payé",
    credit: { montantRestant: 145000, mensualite: 620, taux: 2.8, echeance: "2041" },
    taxe: { montant: 780, echeance: "2026-09-30", statut: "à venir" },
    plateforme: null,
  },
  {
    id: "bien-2",
    nom: "Studio Saint-Gilles",
    adresse: "Chaussée de Waterloo 88, 1060 Saint-Gilles",
    gestion: "agence",
    contact: { nom: "Immo Central", telephone: "02 555 12 34", email: "contact@immocentral.be" },
    loyerMensuel: 680,
    statutLoyer: "payé",
    credit: null,
    taxe: { montant: 540, echeance: "2026-09-30", statut: "à venir" },
    plateforme: null,
  },
  {
    id: "bien-3",
    nom: "Maison Uccle",
    adresse: "Avenue Brugmann 210, 1180 Uccle",
    gestion: "conciergerie",
    contact: { nom: "Casa Concierge", telephone: "0470 22 33 44", email: "hello@casaconcierge.be" },
    loyerMensuel: null,
    statutLoyer: null,
    credit: { montantRestant: 210000, mensualite: 890, taux: 3.1, echeance: "2038" },
    taxe: { montant: 1120, echeance: "2026-09-30", statut: "en retard" },
    plateforme: {
      nom: "Airbnb",
      reservations: [
        { id: "r1", client: "M. & Mme Dubois", arrivee: "2026-08-14", depart: "2026-08-18", montant: 640 },
        { id: "r2", client: "Sophie K.", arrivee: "2026-08-22", depart: "2026-08-25", montant: 480 },
      ],
    },
  },
  {
    id: "bien-4",
    nom: "Appartement Namur",
    adresse: "Rue de Fer 45, 5000 Namur",
    gestion: "direct",
    loyerMensuel: 720,
    statutLoyer: "en retard",
    credit: { montantRestant: 98000, mensualite: 410, taux: 2.5, echeance: "2036" },
    taxe: { montant: 610, echeance: "2026-09-30", statut: "à venir" },
    plateforme: null,
  },
  {
    id: "bien-5",
    nom: "Loft Anvers",
    adresse: "Meir 77, 2000 Antwerpen",
    gestion: "conciergerie",
    contact: { nom: "Stay Antwerp", telephone: "03 456 78 90", email: "info@stayantwerp.be" },
    loyerMensuel: null,
    statutLoyer: null,
    credit: null,
    taxe: { montant: 950, echeance: "2026-09-30", statut: "payé" },
    plateforme: {
      nom: "Booking.com",
      reservations: [{ id: "r3", client: "Lars Petersen", arrivee: "2026-08-10", depart: "2026-08-13", montant: 510 }],
    },
  },
];

const GESTION_LABEL = { direct: "Gestion directe", agence: "Agence immobilière", conciergerie: "Conciergerie" };

/* --------------------------- composants --------------------------- */

function Pastille({ statut }) {
  const map = {
    payée: { bg: "#E4F1EB", fg: C.mine, label: "Payée" },
    "en attente": { bg: "#E9ECF1", fg: C.l1, label: "En attente" },
    "en retard": { bg: "#F7E5E2", fg: C.alert, label: "En retard" },
    relancée: { bg: "#FBF5D2", fg: "#7A6A10", label: "Relancée" },
    "à fournir": { bg: "#F7E5E2", fg: C.alert, label: "À fournir" },
    envoyé: { bg: "#FBF5D2", fg: "#7A6A10", label: "Envoyé · à vérifier" },
    validé: { bg: "#E4F1EB", fg: C.mine, label: "Validé" },
  };
  const s = map[statut] || map["en attente"];
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium"
      style={{ background: s.bg, color: s.fg }}
    >
      {s.label}
    </span>
  );
}

function Carte({ children, className = "", ...rest }) {
  return (
    <div
      className={`rounded-2xl ${className}`}
      style={{ background: C.surface, border: `1px solid ${C.line}` }}
      {...rest}
    >
      {children}
    </div>
  );
}

function Titre({ eyebrow, children }) {
  return (
    <div className="mb-5">
      {eyebrow && (
        <div className="nt-eyebrow mb-1" style={{ color: C.muted }}>
          {eyebrow}
        </div>
      )}
      <h1 className="nt-display text-2xl md:text-3xl" style={{ color: C.ink }}>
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

const RESUMES_DEMO = {
  mois: { label: "Ce mois-ci", revenus: 3200, depenses: 890, net: 2310, evolution: "+8 % vs mois dernier" },
  trimestre: { label: "Ce trimestre", revenus: 9750, depenses: 2640, net: 7110, evolution: "+12 % vs trimestre dernier" },
  semestre: { label: "Ce semestre", revenus: 18900, depenses: 5320, net: 13580, evolution: "+5 % vs semestre dernier" },
  annee: { label: "Cette année", revenus: 34200, depenses: 9870, net: 24330, evolution: "+15 % vs année dernière" },
};

const CONSEILS_DEMO = [
  "Ton activité progresse régulièrement — ça peut valoir le coup d'évaluer un passage en société pour optimiser ta fiscalité.",
  "Provisionne un peu plus chaque mois pour lisser le paiement de tes cotisations sociales trimestrielles.",
  "Vérifie que tu es toujours dans les plafonds du régime fiscal que tu utilises actuellement.",
];

const LOGICIELS_COMPTABLES = ["Winbooks", "Yuki", "Exact Online", "Adsolut", "Horus", "Silverfin"];

const PLANS_PREMIUM = [
  {
    id: "essentiel",
    nom: "Essentiel",
    prix: 19,
    avantages: ["Messagerie directe avec ton comptable", "Conseils personnalisés", "Résumés mois / trimestre / semestre / année"],
  },
  {
    id: "pro",
    nom: "Pro",
    prix: 49,
    avantages: [
      "Tout Essentiel",
      "Connexion au logiciel comptable de ton comptable",
      "Documents synchronisés automatiquement, sans double encodage",
    ],
  },
];

function PremiumZone({
  titreBouton = "Passer en Premium",
  sousTitre = "Discute directement avec ton comptable",
  avecConnexionLogiciel = false,
}) {
  const [sheetOuvert, setSheetOuvert] = useState(false);
  const [planChoisi, setPlanChoisi] = useState("essentiel");
  const [abonnement, setAbonnement] = useState(null); // null | "essentiel" | "pro"
  const [vue, setVue] = useState("messagerie");
  const [messages, setMessages] = useState([
    { id: 1, de: "comptable", texte: "Salut ! Je suis là si tu as une question sur tes documents ou ton activité.", heure: "09:14" },
  ]);
  const [brouillon, setBrouillon] = useState("");
  const [periode, setPeriode] = useState("mois");
  const [logicielChoisi, setLogicielChoisi] = useState(null);
  const [connexionEnCours, setConnexionEnCours] = useState(false);
  const [connecte, setConnecte] = useState(false);

  const plansAffiches = avecConnexionLogiciel ? PLANS_PREMIUM : PLANS_PREMIUM.slice(0, 1);
  const planActuel = PLANS_PREMIUM.find((p) => p.id === abonnement);

  const heureActuelle = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const envoyerMessage = () => {
    if (!brouillon.trim()) return;
    const texte = brouillon.trim();
    setMessages((m) => [...m, { id: m.length + 1, de: "moi", texte, heure: heureActuelle() }]);
    setBrouillon("");
    setTimeout(() => {
      setMessages((m) => [
        ...m,
        { id: m.length + 1, de: "comptable", texte: "Merci, je regarde ça et je te réponds rapidement.", heure: heureActuelle() },
      ]);
    }, 1200);
  };

  const connecterLogiciel = () => {
    if (!logicielChoisi) return;
    setConnexionEnCours(true);
    setTimeout(() => {
      setConnexionEnCours(false);
      setConnecte(true);
    }, 1200);
  };

  const onglets = [
    ["messagerie", "Messagerie"],
    ["conseils", "Conseils"],
    ["resumes", "Résumés"],
    ...(abonnement === "pro" ? [["connexion", "Connexion"]] : []),
  ];

  return (
    <>
      <button
        onClick={() => setSheetOuvert(true)}
        className="nt-action w-full rounded-2xl p-4 flex items-center gap-3 text-left mb-5"
        style={{ background: "#1F1B3A", color: "#fff" }}
      >
        <div className="rounded-xl p-2 shrink-0" style={{ background: "rgba(255,255,255,.14)" }}>
          <Sparkles size={17} />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-medium">{abonnement ? `Espace ${planActuel.nom}` : titreBouton}</div>
          <div className="text-xs truncate" style={{ opacity: 0.72 }}>
            {abonnement ? "Messagerie, conseils et résumés" : sousTitre}
          </div>
        </div>
      </button>

      <Sheet open={sheetOuvert} onClose={() => setSheetOuvert(false)} titre={abonnement ? `Espace ${planActuel.nom}` : "netto Premium"}>
        {!abonnement ? (
          <div>
            <div className="space-y-3 mb-5">
              {plansAffiches.map((plan) => (
                <button
                  key={plan.id}
                  onClick={() => setPlanChoisi(plan.id)}
                  aria-pressed={planChoisi === plan.id}
                  className="nt-action w-full text-left rounded-2xl p-5"
                  style={{
                    background: planChoisi === plan.id ? C.ink : C.paper,
                    color: planChoisi === plan.id ? "#fff" : C.ink,
                    border: `1px solid ${planChoisi === plan.id ? C.ink : C.line}`,
                  }}
                >
                  <div className="flex items-baseline justify-between mb-3">
                    <div className="nt-eyebrow" style={{ color: planChoisi === plan.id ? "rgba(255,255,255,.7)" : C.muted }}>
                      {plan.nom}
                    </div>
                    <div className="nt-display text-2xl">
                      {plan.prix}&nbsp;€<span className="text-sm font-normal"> /mois</span>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {plan.avantages.map((a) => (
                      <div key={a} className="flex items-start gap-2 text-xs">
                        <Check size={12} className="mt-0.5 shrink-0" />
                        <span>{a}</span>
                      </div>
                    ))}
                  </div>
                </button>
              ))}
            </div>

            {avecConnexionLogiciel && (
              <p className="text-xs mb-5 leading-relaxed" style={{ color: C.muted }}>
                netto ne remplace pas le logiciel que ton comptable utilise déjà — le plan Pro lui envoie directement
                tes documents et tes chiffres dedans, sans qu'il doive tout ressaisir.
              </p>
            )}

            <button
              onClick={() => setAbonnement(planChoisi)}
              className="nt-action w-full rounded-2xl py-3.5 font-medium"
              style={{ background: C.ink, color: "#fff" }}
            >
              S'abonner — {PLANS_PREMIUM.find((p) => p.id === planChoisi).prix}&nbsp;€/mois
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
                  style={{ background: vue === cle ? C.ink : C.paper, color: vue === cle ? "#fff" : C.ink }}
                >
                  {label}
                </button>
              ))}
            </div>

            {vue === "messagerie" && (
              <div>
                <div className="space-y-2.5 mb-3 max-h-72 overflow-y-auto pr-1">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex ${m.de === "moi" ? "justify-end" : "justify-start"}`}>
                      <div
                        className="rounded-2xl px-3.5 py-2.5 max-w-[80%]"
                        style={{ background: m.de === "moi" ? C.ink : C.paper, color: m.de === "moi" ? "#fff" : C.ink }}
                      >
                        <div className="text-sm">{m.texte}</div>
                        <div className="text-[10px] mt-1" style={{ opacity: 0.6 }}>
                          {m.heure}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={brouillon}
                    onChange={(e) => setBrouillon(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && envoyerMessage()}
                    placeholder="Écris ton message…"
                    className="flex-1 rounded-xl px-3 py-2.5 text-sm"
                    style={inputStyle}
                  />
                  <button onClick={envoyerMessage} className="rounded-xl px-4" style={{ background: C.ink, color: "#fff" }}>
                    <Send size={16} />
                  </button>
                </div>
              </div>
            )}

            {vue === "conseils" && (
              <div className="space-y-3">
                {CONSEILS_DEMO.map((c, i) => (
                  <Carte key={i} className="p-4">
                    <div className="text-sm" style={{ color: C.ink }}>
                      {c}
                    </div>
                  </Carte>
                ))}
              </div>
            )}

            {vue === "resumes" && (
              <div>
                <div className="flex gap-2 mb-4 flex-wrap">
                  {Object.entries(RESUMES_DEMO).map(([cle, r]) => (
                    <button
                      key={cle}
                      onClick={() => setPeriode(cle)}
                      aria-pressed={periode === cle}
                      className="rounded-full px-3 py-1.5 text-sm"
                      style={{
                        background: periode === cle ? C.ink : C.surface,
                        color: periode === cle ? "#fff" : C.ink,
                        border: `1px solid ${periode === cle ? C.ink : C.line}`,
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <Carte className="p-5">
                  <div className="flex justify-between text-sm mb-2">
                    <span style={{ color: C.muted }}>Revenus</span>
                    <span className="nt-mono" style={{ color: C.ink }}>
                      {eur(RESUMES_DEMO[periode].revenus)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm mb-2">
                    <span style={{ color: C.muted }}>Dépenses</span>
                    <span className="nt-mono" style={{ color: C.ink }}>
                      {eur(RESUMES_DEMO[periode].depenses)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm pt-2 mb-3" style={{ borderTop: `1px solid ${C.line}` }}>
                    <span style={{ color: C.ink }}>Net</span>
                    <span className="nt-mono font-medium" style={{ color: C.mine }}>
                      {eur(RESUMES_DEMO[periode].net)}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: C.l1 }}>
                    {RESUMES_DEMO[periode].evolution}
                  </div>
                </Carte>
              </div>
            )}

            {vue === "connexion" && (
              <div>
                {connecte ? (
                  <Carte className="p-4 flex items-center gap-3">
                    <div className="rounded-xl p-2 shrink-0" style={{ background: "#E4F1EB" }}>
                      <Check size={17} style={{ color: C.mine }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium" style={{ color: C.ink }}>
                        Connecté à {logicielChoisi}
                      </div>
                      <div className="text-xs" style={{ color: C.muted }}>
                        Tes documents et chiffres y sont synchronisés automatiquement.
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setConnecte(false);
                        setLogicielChoisi(null);
                      }}
                      className="text-xs shrink-0 underline underline-offset-2"
                      style={{ color: C.muted }}
                    >
                      Déconnecter
                    </button>
                  </Carte>
                ) : connexionEnCours ? (
                  <div className="py-14 flex flex-col items-center gap-3">
                    <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
                    <div className="text-sm" style={{ color: C.muted }}>
                      Connexion à {logicielChoisi}…
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm mb-4" style={{ color: C.muted }}>
                      Quel logiciel utilise ton comptable ?
                    </p>
                    <div className="flex flex-wrap gap-2 mb-5">
                      {LOGICIELS_COMPTABLES.map((l) => (
                        <button
                          key={l}
                          onClick={() => setLogicielChoisi(l)}
                          aria-pressed={logicielChoisi === l}
                          className="rounded-full px-3 py-1.5 text-sm"
                          style={{
                            background: logicielChoisi === l ? C.ink : C.surface,
                            color: logicielChoisi === l ? "#fff" : C.ink,
                            border: `1px solid ${logicielChoisi === l ? C.ink : C.line}`,
                          }}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={connecterLogiciel}
                      disabled={!logicielChoisi}
                      className="nt-action w-full rounded-2xl py-3.5 font-medium"
                      style={{
                        background: logicielChoisi ? C.ink : C.line,
                        color: logicielChoisi ? "#fff" : C.muted,
                      }}
                    >
                      Connecter
                    </button>
                  </div>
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

function Accueil({ chiffres, factures = [], onNav, onNouvelleFacture, onScan, prenom = "Toi" }) {
  const [monte, setMonte] = useState(false);
  const [couche, setCouche] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setMonte(true), 60);
    return () => clearTimeout(t);
  }, []);

  const { solde, aToi, tva, cotis, impots, facture, encaisse, attente } = chiffres;

  const couches = [
    { cle: "toi", label: "À toi", montant: aToi, couleur: C.mine, phrase: "Ce que tu peux dépenser sans mauvaise surprise. Tout le reste est déjà promis à quelqu'un d'autre." },
    { cle: "impots", label: "Impôts", montant: impots, couleur: C.l3, phrase: "Provision pour ta déclaration. Estimation large : mieux vaut en avoir trop mis que pas assez." },
    { cle: "cotis", label: "Cotisations", montant: cotis, couleur: C.l2, phrase: "Ta caisse d'assurances sociales prélève chaque trimestre. Ce montant part le 30 septembre." },
    { cle: "tva", label: "TVA", montant: tva, couleur: C.l1, phrase: "La TVA que tes clients t'ont payée ne t'appartient pas : tu la reverses au T3, moins celle de tes achats." },
  ];

  const prochaine = ECHEANCES.map((e) => ({ ...e, j: joursRestants(e.date) })).sort((a, b) => a.j - b.j)[0];
  const detail = couches.find((c) => c.cle === couche);
  // Référence pour les hauteurs : au moins la somme des couches, pour ne
  // jamais dépasser 100 % même si le réservé (TVA+cotis+impôts) excède le solde.
  const reference = Math.max(solde, couches.reduce((s, c) => s + c.montant, 0), 1);

  const enAttente = factures.filter((f) => f.statut === "en attente" || f.statut === "relancée");
  const cetteSemaine = enAttente.filter((f) => joursRestants(f.echeance) <= 7);
  const montantCetteSemaine = cetteSemaine.reduce((s, f) => s + f.ht * (1 + (f.tauxTva ?? 21) / 100), 0);
  const montantEnAttenteTotal = enAttente.reduce((s, f) => s + f.ht * (1 + (f.tauxTva ?? 21) / 100), 0);

  return (
    <div>
      <Titre eyebrow="Trimestre en cours · T3 2026">Salut {prenom}</Titre>

      {enAttente.length > 0 && (
        <Carte className="p-4 mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-medium text-sm" style={{ color: C.ink }}>
              {cetteSemaine.length > 0
                ? `${eur(montantCetteSemaine)} attendus cette semaine`
                : `${eur(montantEnAttenteTotal)} en attente de paiement`}
            </div>
            <div className="text-xs mt-0.5" style={{ color: C.muted }}>
              {enAttente.length} facture{enAttente.length > 1 ? "s" : ""} pas encore payée{enAttente.length > 1 ? "s" : ""}
            </div>
          </div>
          <button
            onClick={() => onNav("factures")}
            className="text-xs shrink-0 rounded-full px-3 py-1.5 font-medium"
            style={{ background: C.paper, color: C.ink }}
          >
            Voir
          </button>
        </Carte>
      )}

      <Carte className="p-5 md:p-7 mb-4">
        <div className="md:flex md:gap-8 md:items-center">
          {/* la colonne : signature de l'app */}
          <div className="flex gap-4 items-stretch md:w-1/2">
            <div
              className="w-14 md:w-16 rounded-xl overflow-hidden flex flex-col justify-end"
              style={{ height: 268, background: C.paper }}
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
                  tabIndex={-1}
                />
              ))}
            </div>

            <div className="flex-1 flex flex-col justify-between" style={{ height: 268 }}>
              {couches.map((c) => (
                <button
                  key={c.cle}
                  onClick={() => setCouche(couche === c.cle ? null : c.cle)}
                  className="text-left w-full py-1"
                  aria-pressed={couche === c.cle}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block rounded-full"
                      style={{ width: 8, height: 8, background: c.couleur }}
                    />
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

          <div className="mt-6 md:mt-0 md:w-1/2">
            <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
              Tu peux te payer
            </div>
            <div className="nt-surligne inline-block">
              <span className="nt-display nt-mono text-4xl md:text-5xl" style={{ color: C.ink }}>
                {eur0(aToi)}
              </span>
            </div>
            <p className="text-sm mt-3" style={{ color: C.muted }}>
              Il y a {eur(solde)} sur ton compte. {eur0(tva + cotis + impots)} sont déjà réservés
              pour l'État — touche pas.
            </p>

            <div
              className="mt-4 rounded-xl p-3 text-sm nt-detail"
              style={{
                background: detail ? C.paper : "transparent",
                color: C.ink,
                minHeight: 68,
                border: detail ? `1px solid ${C.line}` : "1px solid transparent",
              }}
              aria-live="polite"
            >
              {detail ? (
                <>
                  <strong className="block mb-1">{detail.label}</strong>
                  {detail.phrase}
                </>
              ) : (
                <span style={{ color: C.muted }}>
                  Touche une barre pour savoir à qui appartient cet argent.
                </span>
              )}
            </div>
          </div>
        </div>
      </Carte>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <button onClick={onNouvelleFacture} className="nt-action p-4 rounded-2xl text-left" style={{ background: C.ink, color: "#fff" }}>
          <Plus size={18} className="mb-6" />
          <div className="font-medium">Facturer</div>
          <div className="text-xs opacity-70">3 champs, c'est parti</div>
        </button>
        <button onClick={onScan} className="nt-action p-4 rounded-2xl text-left" style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}>
          <Camera size={18} className="mb-6" />
          <div className="font-medium">Photographier un ticket</div>
          <div className="text-xs" style={{ color: C.muted }}>On lit le montant pour toi</div>
        </button>
      </div>

      <Carte className="p-4 mb-4">
        <button onClick={() => onNav("impots")} className="w-full flex items-center justify-between text-left">
          <div className="flex items-center gap-3">
            <div className="rounded-xl p-2" style={{ background: C.paper }}>
              <Clock size={18} style={{ color: C.ink }} />
            </div>
            <div>
              <div className="font-medium text-sm" style={{ color: C.ink }}>
                {prochaine.titre}
              </div>
              <div className="text-xs" style={{ color: C.muted }}>
                Dans {prochaine.j} jours · argent déjà mis de côté
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ color: C.muted }} />
        </button>
      </Carte>

      <Carte className="p-4">
        <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
          Ce trimestre
        </div>
        <div className="grid grid-cols-3 gap-2">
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
      </Carte>
    </div>
  );
}

/* ------------------------- écran : factures ------------------------ */

function Factures({ factures, onRelancer, onNouvelle }) {
  const [filtre, setFiltre] = useState("toutes");
  const liste = factures.filter((f) => (filtre === "impayées" ? f.statut !== "payée" : true));
  const ttc = (f) => f.ht * (1 + (f.tauxTva ?? 21) / 100);
  const du = factures.filter((f) => f.statut !== "payée").reduce((s, f) => s + ttc(f), 0);

  return (
    <div>
      <div className="flex items-start justify-between">
        <Titre eyebrow="Suivi des paiements">Factures</Titre>
        <button
          onClick={onNouvelle}
          className="nt-action rounded-full px-4 py-2.5 text-sm font-medium flex items-center gap-1.5"
          style={{ background: C.ink, color: "#fff" }}
        >
          <Plus size={16} /> Nouvelle
        </button>
      </div>

      {du > 0 && (
        <Carte className="p-4 mb-4 flex items-center gap-3">
          <div className="rounded-xl p-2" style={{ background: "#F7E5E2" }}>
            <AlertTriangle size={18} style={{ color: C.alert }} />
          </div>
          <div>
            <div className="nt-mono text-lg" style={{ color: C.ink }}>
              {eur(du)}
            </div>
            <div className="text-xs" style={{ color: C.muted }}>
              chez tes clients, pas encore sur ton compte
            </div>
          </div>
        </Carte>
      )}

      <div className="flex gap-2 mb-4">
        {["toutes", "impayées"].map((f) => (
          <button
            key={f}
            onClick={() => setFiltre(f)}
            aria-pressed={filtre === f}
            className="rounded-full px-3.5 py-1.5 text-sm capitalize"
            style={{
              background: filtre === f ? C.ink : C.surface,
              color: filtre === f ? "#fff" : C.muted,
              border: `1px solid ${filtre === f ? C.ink : C.line}`,
            }}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {liste.map((f) => (
          <Carte key={f.id} className="p-4">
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
                <div className="text-xs mt-0.5 flex items-center gap-1.5 flex-wrap" style={{ color: C.muted }}>
                  <span>
                    {f.id} · émise le {jour(f.date)} · échéance {jour(f.echeance)}
                  </span>
                  {f.peppol && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                      style={{ background: "#E7ECFB", color: C.l1 }}
                      title={`Envoyée via Peppol${f.numeroEntreprise ? " · " + f.numeroEntreprise : ""}`}
                    >
                      Peppol
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="nt-mono" style={{ color: C.ink }}>
                  {eur(ttc(f))}
                </div>
                <div className="mt-1.5">
                  <Pastille statut={f.statut} />
                </div>
              </div>
            </div>
            {(f.statut === "en retard" || f.statut === "relancée") && (
              <button
                onClick={() => onRelancer(f)}
                disabled={f.statut === "relancée"}
                className="nt-action mt-3 w-full rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-2"
                style={{
                  background: f.statut === "relancée" ? C.paper : "#F7E5E2",
                  color: f.statut === "relancée" ? C.muted : C.alert,
                }}
              >
                {f.statut === "relancée" ? (
                  <>
                    <Check size={15} /> Rappel envoyé
                  </>
                ) : (
                  <>
                    <Mail size={15} /> Envoyer un rappel poli
                  </>
                )}
              </button>
            )}
          </Carte>
        ))}
      </div>
    </div>
  );
}

/* ------------------------- écran : dépenses ------------------------ */

function Depenses({ depenses, onScan, onManuel }) {
  const totalTva = depenses.reduce((s, d) => s + d.tva * d.deduct, 0);

  return (
    <div>
      <Titre eyebrow="Tes achats professionnels">Dépenses</Titre>

      <button
        onClick={onScan}
        className="nt-action w-full rounded-2xl p-6 mb-3 flex flex-col items-center gap-2"
        style={{ background: C.ink, color: "#fff" }}
      >
        <Camera size={26} />
        <span className="font-medium">Prendre le ticket en photo</span>
        <span className="text-xs opacity-70">Montant, TVA et catégorie remplis tout seuls</span>
      </button>

      <button
        onClick={onManuel}
        className="nt-action w-full rounded-2xl py-3 mb-4 text-sm font-medium flex items-center justify-center gap-2"
        style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
      >
        <Pencil size={15} /> Encoder à la main
      </button>

      <Carte className="p-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="text-sm" style={{ color: C.ink }}>
            TVA que tu récupères ce trimestre
          </div>
          <div className="nt-mono" style={{ color: C.mine }}>
            + {eur(totalTva)}
          </div>
        </div>
      </Carte>

      <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
        Juillet — août 2026
      </div>
      <div className="space-y-2">
        {depenses.map((d) => (
          <Carte key={d.id} className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium truncate" style={{ color: C.ink }}>
                {d.marchand}
              </div>
              <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                {jour(d.date)} · {d.note}
                {d.deduct < 1 && ` · déductible à ${Math.round(d.deduct * 100)} %`}
              </div>
            </div>
            <div className="nt-mono shrink-0" style={{ color: C.ink }}>
              {eur(d.ttc)}
            </div>
          </Carte>
        ))}
      </div>
    </div>
  );
}

/* -------------------------- écran : impôts ------------------------- */

function Impots({ chiffres, docs, onAjoutDoc, onEnvoyer, comptable, rdv, onOuvrirRdv }) {
  const { tva, cotis, impots } = chiffres;
  const [annee, setAnnee] = useState("Tout");
  const annees = ["Tout", ...Array.from(new Set(docs.map((d) => d.annee))).sort().reverse()];
  const visibles = docs.filter((d) => annee === "Tout" || d.annee === annee);

  const lignes = [
    { titre: "TVA · T3", montant: tva, date: "2026-10-20", note: "TVA reçue de tes clients moins celle de tes achats" },
    { titre: "Cotisations sociales · T3", montant: cotis, date: "2026-09-30", note: "Environ 20,5 % de ton bénéfice" },
    { titre: "Provision impôts", montant: impots, date: "2027-06-30", note: "Mise de côté pour ta déclaration de l'an prochain" },
  ];

  return (
    <div>
      <Titre eyebrow="Rien à calculer, juste à payer">Impôts</Titre>

      <PremiumZone
        titreBouton="Passer en Premium"
        sousTitre="Messagerie, conseils et résumés avec ton comptable"
        avecConnexionLogiciel
      />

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
                  RDV {rdv.mode === "visio" ? "visio" : "téléphonique"} confirmé
                </div>
                <div className="text-xs truncate" style={{ color: C.muted }}>
                  {jourLong(rdv.date)} à {rdv.heure}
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
              style={{ background: C.ink, color: "#fff" }}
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
                <Check size={14} /> Déjà mis de côté
              </div>
            </Carte>
          );
        })}
      </div>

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
              background: annee === a ? C.ink : C.surface,
              color: annee === a ? "#fff" : C.muted,
              border: `1px solid ${annee === a ? C.ink : C.line}`,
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
        style={{ background: C.ink, color: "#fff" }}
      >
        <Send size={15} /> Tout envoyer à mon comptable
      </button>

      <p className="text-xs mt-4 leading-relaxed" style={{ color: C.muted }}>
        {comptable?.type === "autre"
          ? `Envoyé directement à ${comptable.nom || comptable.email}. Chiffres d'exemple, à valider avec lui.`
          : "Chiffres d'exemple. Les taux utilisés ici sont des estimations prudentes, pas un calcul officiel — ta caisse sociale et ton comptable ont le dernier mot."}
      </p>
    </div>
  );
}

/* ---------------------------- coquille visuelle -------------------------- */

function Coquille({ children }) {
  return (
    <div className="min-h-screen w-full" style={{ background: C.paper }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Instrument+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        .nt-root, .nt-root button, .nt-root input { font-family: 'Instrument Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; }
        .nt-root .nt-display { font-family: 'Bricolage Grotesque', 'Instrument Sans', system-ui, sans-serif; font-weight: 700; letter-spacing: -0.02em; }
        .nt-root .nt-mono { font-family: 'IBM Plex Mono', ui-monospace, 'SF Mono', monospace; font-variant-numeric: tabular-nums; }
        .nt-eyebrow { font-size: 11px; letter-spacing: .09em; text-transform: uppercase; font-weight: 600; }
        .nt-couche { transition: height .9s cubic-bezier(.22,.8,.28,1), opacity .25s ease; }
        .nt-action { transition: transform .12s ease, filter .12s ease; }
        .nt-action:active { transform: scale(.985); }
        .nt-action:hover { filter: brightness(1.06); }
        .nt-detail { transition: background .2s ease; }
        .nt-surligne { position: relative; }
        .nt-surligne::after { content:''; position:absolute; left:-4px; right:-4px; bottom:4px; height:12px; background:${C.marker}; z-index:0; opacity:.85; }
        .nt-surligne > span { position: relative; z-index: 1; }
        .nt-sheet { animation: ntUp .28s cubic-bezier(.22,.8,.28,1); }
        .nt-toast { animation: ntUp .24s ease; }
        @keyframes ntUp { from { opacity:0; transform: translateY(14px); } to { opacity:1; transform:none; } }
        .nt-root :focus-visible { outline: 2px solid ${C.ink}; outline-offset: 2px; border-radius: 6px; }
        .nt-root input:focus { outline: 2px solid ${C.ink}; outline-offset: 1px; }
        @media (prefers-reduced-motion: reduce) { .nt-couche, .nt-action, .nt-sheet, .nt-toast, .nt-detail { transition: none !important; animation: none !important; } }
      `}</style>
      <div className="nt-root">{children}</div>
    </div>
  );
}

/* ----------------------------- logos tiers ----------------------------- */

function LogoGoogle() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.08 3.56-5.14 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.96 11.96 0 0 0 0 12c0 1.93.46 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.94 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

function LogoApple() {
  return (
    <svg width="14" height="14" viewBox="0 0 384 512" fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

/* ------------------------- écran : connexion ------------------------- */

function Connexion({ onConnecte }) {
  const [mode, setMode] = useState("connexion"); // connexion | inscription
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [chargement, setChargement] = useState(false);

  const emailValide = /\S+@\S+\.\S+/.test(email);
  const peutValider = emailValide && motDePasse.length >= 6 && (mode === "connexion" || nom.trim());

  const valider = () => {
    if (!peutValider || chargement) return;
    setChargement(true);
    setTimeout(() => onConnecte({ nom: nom.trim() || email.split("@")[0] }), 900);
  };

  const connexionRapide = (fournisseur) => {
    if (chargement) return;
    setChargement(true);
    setTimeout(
      () => onConnecte({ nom: fournisseur === "google" ? "Ton compte Google" : "Ton compte Apple" }),
      900
    );
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="nt-display text-2xl mb-1" style={{ color: C.ink }}>
            netto
          </div>
          <div className="text-sm" style={{ color: C.muted }}>
            ta compta, sans compta
          </div>
        </div>

        {chargement ? (
          <div className="py-14 flex flex-col items-center gap-3">
            <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
            <div className="text-sm" style={{ color: C.muted }}>
              Connexion…
            </div>
          </div>
        ) : (
          <>
            <div className="flex gap-1 mb-6 rounded-xl p-1" style={{ background: C.paper }}>
              <button
                onClick={() => setMode("connexion")}
                aria-pressed={mode === "connexion"}
                className="flex-1 rounded-lg py-2 text-sm font-medium"
                style={{ background: mode === "connexion" ? C.surface : "transparent", color: C.ink }}
              >
                Se connecter
              </button>
              <button
                onClick={() => setMode("inscription")}
                aria-pressed={mode === "inscription"}
                className="flex-1 rounded-lg py-2 text-sm font-medium"
                style={{ background: mode === "inscription" ? C.surface : "transparent", color: C.ink }}
              >
                Créer un compte
              </button>
            </div>

            <div className="space-y-2.5 mb-5">
              <button
                onClick={() => connexionRapide("google")}
                className="nt-action w-full rounded-xl py-3 text-sm font-medium flex items-center justify-center gap-2"
                style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
              >
                <LogoGoogle /> Continuer avec Google
              </button>
              <button
                onClick={() => connexionRapide("apple")}
                className="nt-action w-full rounded-xl py-3 text-sm font-medium flex items-center justify-center gap-2"
                style={{ background: C.ink, color: "#fff" }}
              >
                <LogoApple /> Continuer avec Apple
              </button>
            </div>

            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 h-px" style={{ background: C.line }} />
              <span className="text-xs" style={{ color: C.muted }}>
                ou
              </span>
              <div className="flex-1 h-px" style={{ background: C.line }} />
            </div>

            {mode === "inscription" && (
              <input
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                placeholder="Ton nom"
                className="w-full rounded-xl px-4 py-3 text-sm mb-2.5"
                style={inputStyle}
              />
            )}
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              type="email"
              inputMode="email"
              className="w-full rounded-xl px-4 py-3 text-sm mb-2.5"
              style={inputStyle}
            />
            <input
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              placeholder="Mot de passe"
              type="password"
              className="w-full rounded-xl px-4 py-3 text-sm mb-5"
              style={inputStyle}
            />

            {mode === "inscription" && (
              <div className="rounded-xl p-4 mb-5" style={{ background: C.paper }}>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={possedeBiens}
                    onChange={(e) => setPossedeBiens(e.target.checked)}
                    className="mt-0.5"
                    style={{ accentColor: C.ink }}
                  />
                  <span className="text-sm" style={{ color: C.ink }}>
                    J'ai un ou plusieurs biens immobiliers en location
                  </span>
                </label>
                {possedeBiens && (
                  <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
                    <div className="text-xs mb-2" style={{ color: C.muted }}>
                      Combien de biens ?
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setNombreBiens(n)}
                          aria-pressed={nombreBiens === n}
                          className="rounded-full w-9 h-9 text-sm font-medium"
                          style={{
                            background: nombreBiens === n ? C.ink : C.surface,
                            color: nombreBiens === n ? "#fff" : C.ink,
                            border: `1px solid ${nombreBiens === n ? C.ink : C.line}`,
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
              style={{ background: peutValider ? C.ink : C.line, color: peutValider ? "#fff" : C.muted }}
            >
              {mode === "connexion" ? "Se connecter" : "Créer mon compte"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------- écran : choix du profil ------------------------- */

function ChoixProfil({ onChoisir, onDeconnecter }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="nt-display text-2xl mb-1" style={{ color: C.ink }}>
            netto
          </div>
          <div className="text-sm" style={{ color: C.muted }}>
            ta compta, sans compta
          </div>
        </div>
        <Titre eyebrow="Pour commencer">C'est quoi ta situation ?</Titre>
        <div className="space-y-3">
          <button
            onClick={() => onChoisir("independant")}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{ background: C.ink, color: "#fff" }}
          >
            <div className="font-medium mb-1">Je suis indépendant</div>
            <div className="text-sm opacity-70">
              Facturation, TVA, cotisations sociales — je gère mon activité.
            </div>
          </button>
          <button
            onClick={() => onChoisir("simplifie")}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
          >
            <div className="font-medium mb-1">Salarié, chômeur ou ASBL</div>
            <div className="text-sm" style={{ color: C.muted }}>
              Je dépose mes documents, mon comptable s'occupe du reste.
            </div>
          </button>
        </div>
        {onDeconnecter && (
          <button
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
    <div className="min-h-screen flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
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
    <div className="min-h-screen flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <button onClick={onRetour} className="text-sm mb-6" style={{ color: C.muted }}>
          ← Retour
        </button>
        <Titre eyebrow="Une précision">Tu es propriétaire ou locataire ?</Titre>
        <div className="space-y-3 mb-5">
          <button
            onClick={() => choisirStatut("locataire")}
            aria-pressed={statut === "locataire"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: statut === "locataire" ? C.ink : C.surface,
              color: statut === "locataire" ? "#fff" : C.ink,
              border: `1px solid ${statut === "locataire" ? C.ink : C.line}`,
            }}
          >
            <div className="font-medium">Locataire</div>
          </button>
          <button
            onClick={() => choisirStatut("proprietaire")}
            aria-pressed={statut === "proprietaire"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: statut === "proprietaire" ? C.ink : C.surface,
              color: statut === "proprietaire" ? "#fff" : C.ink,
              border: `1px solid ${statut === "proprietaire" ? C.ink : C.line}`,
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
                style={{ background: loue === "oui" ? C.ink : C.paper, color: loue === "oui" ? "#fff" : C.ink }}
              >
                Oui
              </button>
              <button
                onClick={() => setLoue("non")}
                aria-pressed={loue === "non"}
                className="flex-1 rounded-xl py-2.5 text-sm font-medium"
                style={{ background: loue === "non" ? C.ink : C.paper, color: loue === "non" ? "#fff" : C.ink }}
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
                        background: nombreBiens === n ? C.ink : C.surface,
                        color: nombreBiens === n ? "#fff" : C.ink,
                        border: `1px solid ${nombreBiens === n ? C.ink : C.line}`,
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
          style={{ background: peutValider ? C.ink : C.line, color: peutValider ? "#fff" : C.muted }}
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
    <div className="min-h-screen flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md">
        <button onClick={onRetour} className="text-sm mb-6" style={{ color: C.muted }}>
          ← Retour
        </button>
        <Titre eyebrow="Dernière étape">Qui s'occupe de tes impôts ?</Titre>
        <div className="space-y-3 mb-5">
          <button
            onClick={() => setType("moi")}
            aria-pressed={type === "moi"}
            className="nt-action w-full text-left p-5 rounded-2xl"
            style={{
              background: type === "moi" ? C.ink : C.surface,
              color: type === "moi" ? "#fff" : C.ink,
              border: `1px solid ${type === "moi" ? C.ink : C.line}`,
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
              background: type === "autre" ? C.ink : C.surface,
              color: type === "autre" ? "#fff" : C.ink,
              border: `1px solid ${type === "autre" ? C.ink : C.line}`,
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
          style={{ background: peutValider ? C.ink : C.line, color: peutValider ? "#fff" : C.muted }}
        >
          Continuer
        </button>
      </div>
    </div>
  );
}

/* ---------------------------- écran : profil indépendant ------------------- */

function Independant({ onChangerProfil, onDeconnecter, comptable, prenom, nombreBiens = 0 }) {
  const prenomAffiche = prenom || "Toi";
  const [onglet, setOnglet] = useState("accueil");
  const [factures, setFactures] = useState(FACTURES_INIT);
  const [depenses, setDepenses] = useState(DEPENSES_INIT);
  const [docs, setDocs] = useState(DOCS_INIT);
  const [toast, setToast] = useState(null);

  const [sheetFacture, setSheetFacture] = useState(false);
  const [client, setClient] = useState("");
  const [objet, setObjet] = useState("");
  const [montant, setMontant] = useState("");
  const [clientType, setClientType] = useState(null); // "pro" | "particulier"
  const [numeroEntreprise, setNumeroEntreprise] = useState("");
  const [tauxTva, setTauxTva] = useState(21); // 6 | 12 | 21 — taux belges réels
  const [envoiPeppol, setEnvoiPeppol] = useState("idle"); // idle | envoi

  const [sheetScan, setSheetScan] = useState(false);
  const [scanEtat, setScanEtat] = useState("lecture");
  const [ticket, setTicket] = useState(null);

  const [sheetManuel, setSheetManuel] = useState(false);
  const [mMarchand, setMMarchand] = useState("");
  const [mMontant, setMMontant] = useState("");
  const [mTauxTva, setMTauxTva] = useState(21); // 0 | 6 | 12 | 21 — taux choisi pour la dépense manuelle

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
  const [rdv, setRdv] = useState(null);

  const ouvrirRdv = () => {
    setModeRdv(rdv?.mode || "telephone");
    setCreneauChoisi(rdv ? creneaux.find((c) => c.id === rdv.id) || null : null);
    setSheetRdv(true);
  };

  const confirmerRdv = () => {
    if (!creneauChoisi) return;
    setRdv({ ...creneauChoisi, mode: modeRdv });
    setSheetRdv(false);
    setToast(`RDV ${modeRdv === "visio" ? "visio" : "téléphonique"} confirmé le ${jourLong(creneauChoisi.date)} à ${creneauChoisi.heure}`);
  };

  const annulerRdv = () => {
    setRdv(null);
    setSheetRdv(false);
    setToast("Rendez-vous annulé");
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const chiffres = useMemo(() => {
    const ttcFacture = (f) => f.ht * (1 + (f.tauxTva ?? 21) / 100);
    const ht = factures.reduce((s, f) => s + f.ht, 0);
    const tvaCollectee = factures.reduce((s, f) => s + f.ht * ((f.tauxTva ?? 21) / 100), 0);
    const tvaDeductible = depenses.reduce((s, d) => s + d.tva * d.deduct, 0);
    const fraisHt = depenses.reduce((s, d) => s + (d.ttc - d.tva) * d.deduct, 0);
    const base = Math.max(0, ht - fraisHt);
    const cotis = base * TAUX_COTIS;
    const impots = Math.max(0, base - cotis) * TAUX_IMPOT;
    const tvaAPayer = Math.max(0, tvaCollectee - tvaDeductible);
    const encaisse = factures.filter((f) => f.statut === "payée").reduce((s, f) => s + ttcFacture(f), 0);
    const attente = factures.filter((f) => f.statut !== "payée").reduce((s, f) => s + ttcFacture(f), 0);
    const solde = CASH_DEPART + encaisse - depenses.reduce((s, d) => s + d.ttc, 0);
    return {
      solde,
      tva: tvaAPayer,
      cotis,
      impots,
      aToi: Math.max(0, solde - tvaAPayer - cotis - impots),
      facture: factures.reduce((s, f) => s + ttcFacture(f), 0),
      encaisse,
      attente,
    };
  }, [factures, depenses]);

  const montantNum = parseFloat(String(montant).replace(",", ".")) || 0;

  const ouvrirScan = () => {
    setTicket(TICKETS_SIMULES[Math.floor(Math.random() * TICKETS_SIMULES.length)]);
    setScanEtat("lecture");
    setSheetScan(true);
    setTimeout(() => setScanEtat("resultat"), 1600);
  };

  const peutEnvoyerFacture =
    !!client && montantNum > 0 && (clientType !== "pro" || numeroEntrepriseValide(numeroEntreprise));

  const selectionnerClient = (c) => {
    setClient(c.nom);
    setClientType(c.type);
    setNumeroEntreprise(c.numeroEntreprise || "");
  };

  const finaliserFacture = () => {
    const num = prochainId(factures, "F");
    const aujourdhui = new Date();
    const echeance = new Date(aujourdhui.getTime() + 30 * 86400000);
    const estPro = clientType === "pro";
    setFactures([
      {
        id: num,
        client,
        objet: objet.trim(),
        date: aujourdhui.toISOString().slice(0, 10),
        echeance: echeance.toISOString().slice(0, 10),
        ht: montantNum,
        tauxTva: tauxTva,
        statut: "en attente",
        peppol: estPro,
        numeroEntreprise: estPro ? numeroEntreprise.trim() : null,
      },
      ...factures,
    ]);
    setSheetFacture(false);
    setEnvoiPeppol("idle");
    setToast(estPro ? `Facture envoyée via Peppol à ${client}` : `Facture envoyée à ${client}`);
    setClient("");
    setObjet("");
    setMontant("");
    setClientType(null);
    setNumeroEntreprise("");
    setTauxTva(21);
  };

  const envoyerFacture = () => {
    if (!peutEnvoyerFacture) return;
    if (clientType === "pro") {
      setEnvoiPeppol("envoi");
      setTimeout(finaliserFacture, 1100);
    } else {
      finaliserFacture();
    }
  };

  const confirmerTicket = () => {
    setDepenses([
      {
        id: prochainId(depenses, "D"),
        marchand: ticket.marchand,
        note: ticket.note,
        date: new Date().toISOString().slice(0, 10),
        ttc: ticket.ttc,
        tva: ticket.tva,
        deduct: ticket.deduct,
      },
      ...depenses,
    ]);
    setSheetScan(false);
    setToast(`Ticket classé · ${eur(ticket.tva * ticket.deduct)} de TVA récupérée`);
  };

  const ajouterManuel = () => {
    const m = parseFloat(String(mMontant).replace(",", ".")) || 0;
    if (!mMarchand || m <= 0) return;
    const tvaMontant = mTauxTva > 0 ? m - m / (1 + mTauxTva / 100) : 0;
    setDepenses([
      {
        id: prochainId(depenses, "D"),
        marchand: mMarchand,
        note: "Encodé à la main",
        date: new Date().toISOString().slice(0, 10),
        ttc: m,
        tva: tvaMontant,
        deduct: 1,
      },
      ...depenses,
    ]);
    setSheetManuel(false);
    setMMarchand("");
    setMMontant("");
    setMTauxTva(21);
    setToast("Dépense ajoutée");
  };

  const relancer = (f) => {
    setFactures(factures.map((x) => (x.id === f.id ? { ...x, statut: "relancée" } : x)));
    setToast(`Rappel envoyé à ${f.client}`);
  };

  const ajouterDoc = () => {
    setDocs([
      {
        id: prochainId(docs, "X"),
        nom: "Courrier SPF Finances",
        annee: "2026",
        source: "Photo",
        date: new Date().toISOString().slice(0, 10),
      },
      ...docs,
    ]);
    setToast("Document classé dans 2026");
  };

  const onglets = [
    { cle: "accueil", label: "Accueil", Icone: Home },
    { cle: "factures", label: "Factures", Icone: FileText },
    { cle: "depenses", label: "Dépenses", Icone: Receipt },
    { cle: "impots", label: "Impôts", Icone: Landmark },
  ];

  return (
    <>
        {/* barre latérale — desktop */}
        <aside
          className="hidden md:flex fixed left-0 top-0 bottom-0 w-56 flex-col px-4 py-6"
          style={{ background: C.surface, borderRight: `1px solid ${C.line}` }}
        >
          <div className="px-2 mb-8">
            <div className="nt-display text-xl" style={{ color: C.ink }}>
              netto
            </div>
            <div className="text-xs" style={{ color: C.muted }}>
              ta compta, sans compta
            </div>
          </div>
          <nav className="space-y-1">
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
            <div>{prenomAffiche} · indépendant complémentaire</div>
            <div className="mt-1">
              {comptable?.type === "autre" ? `Comptable : ${comptable.nom || comptable.email}` : "Comptable : géré ici"}
            </div>
            <button onClick={onChangerProfil} className="mt-2 underline underline-offset-2">
              Changer de profil
            </button>
            <button onClick={onDeconnecter} className="mt-1 underline underline-offset-2 block">
              Se déconnecter
            </button>
          </div>
        </aside>

        <main className="md:ml-56 px-4 md:px-10 pt-6 pb-28 md:pb-12 max-w-3xl">
          <div className="md:hidden flex justify-end mb-2">
            <button onClick={onChangerProfil} className="text-xs underline underline-offset-2" style={{ color: C.muted }}>
              Changer de profil
            </button>
          </div>
          {onglet === "accueil" && (
            <>
              <Accueil
                chiffres={chiffres}
                factures={factures}
                onNav={setOnglet}
                onNouvelleFacture={() => setSheetFacture(true)}
                onScan={ouvrirScan}
                prenom={prenomAffiche}
              />
              {nombreBiens > 0 && <BiensSection nombreBiens={nombreBiens} />}
            </>
          )}
          {onglet === "factures" && (
            <Factures factures={factures} onRelancer={relancer} onNouvelle={() => setSheetFacture(true)} />
          )}
          {onglet === "depenses" && (
            <Depenses depenses={depenses} onScan={ouvrirScan} onManuel={() => setSheetManuel(true)} />
          )}
          {onglet === "impots" && (
            <Impots
              chiffres={chiffres}
              docs={docs}
              onAjoutDoc={ajouterDoc}
              comptable={comptable}
              rdv={rdv}
              onOuvrirRdv={ouvrirRdv}
              onEnvoyer={() =>
                setToast(
                  comptable?.type === "autre"
                    ? `Dossier envoyé à ${comptable.nom || comptable.email}`
                    : "Dossier partagé avec ton comptable"
                )
              }
            />
          )}
        </main>

        {/* barre du bas — mobile */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 flex"
          style={{ background: C.surface, borderTop: `1px solid ${C.line}` }}
        >
          {onglets.map(({ cle, label, Icone }) => (
            <button
              key={cle}
              onClick={() => setOnglet(cle)}
              className="flex-1 flex flex-col items-center gap-1 py-3"
              style={{ color: onglet === cle ? C.ink : C.muted }}
              aria-current={onglet === cle ? "page" : undefined}
            >
              <Icone size={19} />
              <span className="font-medium" style={{ fontSize: 11 }}>
                {label}
              </span>
              <span
                className="block rounded-full"
                style={{
                  width: 18,
                  height: 3,
                  background: onglet === cle ? C.marker : "transparent",
                }}
              />
            </button>
          ))}
        </nav>

        {/* nouvelle facture */}
        <Sheet open={sheetFacture} onClose={() => setSheetFacture(false)} titre="Nouvelle facture">
          {envoiPeppol === "envoi" ? (
            <div className="py-14 flex flex-col items-center gap-3">
              <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
              <div className="text-sm" style={{ color: C.muted }}>
                Envoi via Peppol…
              </div>
            </div>
          ) : (
            <>
              <Champ label="Pour qui ?">
                <div className="flex flex-wrap gap-2 mb-2">
                  {CLIENTS.map((c) => (
                    <button
                      key={c.nom}
                      onClick={() => selectionnerClient(c)}
                      aria-pressed={client === c.nom}
                      className="rounded-full px-3 py-1.5 text-sm"
                      style={{
                        background: client === c.nom ? C.ink : C.paper,
                        color: client === c.nom ? "#fff" : C.ink,
                        border: `1px solid ${client === c.nom ? C.ink : C.line}`,
                      }}
                    >
                      {c.nom}
                    </button>
                  ))}
                </div>
                <input
                  value={CLIENTS.some((c) => c.nom === client) ? "" : client}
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
                        background: clientType === "particulier" ? C.ink : C.paper,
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
                        background: clientType === "pro" ? C.ink : C.paper,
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
                        background: tauxTva === t ? C.ink : C.paper,
                        color: tauxTva === t ? "#fff" : C.ink,
                      }}
                    >
                      {t} %
                    </button>
                  ))}
                </div>
              </Champ>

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
                    {eur(montantNum * (tauxTva / 100) + montantNum * 0.45)}
                  </span>
                </div>
                <div className="flex justify-between text-sm pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
                  <span style={{ color: C.ink }}>Il te reste</span>
                  <span className="nt-mono font-medium" style={{ color: C.mine }}>
                    {eur(montantNum * 0.55)}
                  </span>
                </div>
              </div>

              {clientType === "pro" && (
                <div className="flex items-center gap-2 mb-4 text-xs" style={{ color: C.l1 }}>
                  <Landmark size={14} /> Cette facture sera transmise via le réseau Peppol.
                </div>
              )}

              <button
                onClick={envoyerFacture}
                disabled={!peutEnvoyerFacture}
                className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
                style={{
                  background: !peutEnvoyerFacture ? C.line : C.ink,
                  color: !peutEnvoyerFacture ? C.muted : "#fff",
                }}
              >
                <Send size={16} /> {clientType === "pro" ? "Envoyer via Peppol" : "Envoyer la facture"}
              </button>
            </>
          )}
        </Sheet>

        {/* scan d'un ticket */}
        <Sheet open={sheetScan} onClose={() => setSheetScan(false)} titre="Ticket">
          {scanEtat === "lecture" ? (
            <div className="py-14 flex flex-col items-center gap-3">
              <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
              <div className="text-sm" style={{ color: C.muted }}>
                Lecture du ticket…
              </div>
            </div>
          ) : (
            ticket && (
              <div>
                <div className="rounded-2xl p-5 mb-4" style={{ background: C.paper }}>
                  <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
                    Lu sur le ticket
                  </div>
                  <div className="nt-display text-xl mb-1" style={{ color: C.ink }}>
                    {ticket.marchand}
                  </div>
                  <div className="nt-mono text-3xl mb-4" style={{ color: C.ink }}>
                    {eur(ticket.ttc)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full px-3 py-1 text-xs" style={{ background: C.surface, color: C.ink, border: `1px solid ${C.line}` }}>
                      {ticket.categorie}
                    </span>
                    <span className="rounded-full px-3 py-1 text-xs" style={{ background: C.surface, color: C.ink, border: `1px solid ${C.line}` }}>
                      Déductible à {Math.round(ticket.deduct * 100)} %
                    </span>
                    <span className="rounded-full px-3 py-1 text-xs" style={{ background: "#E4F1EB", color: C.mine }}>
                      + {eur(ticket.tva * ticket.deduct)} de TVA récupérée
                    </span>
                  </div>
                </div>
                <p className="text-sm mb-4" style={{ color: C.muted }}>
                  Vérifie juste le montant. Le reste, on l'a déduit du ticket — tu ne choisis aucune
                  catégorie comptable.
                </p>
                <button
                  onClick={confirmerTicket}
                  className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
                  style={{ background: C.ink, color: "#fff" }}
                >
                  <Check size={16} /> C'est bon, classe-le
                </button>
              </div>
            )
          )}
        </Sheet>

        {/* dépense manuelle */}
        <Sheet open={sheetManuel} onClose={() => setSheetManuel(false)} titre="Encoder une dépense">
          <Champ label="Chez qui ?">
            <input
              value={mMarchand}
              onChange={(e) => setMMarchand(e.target.value)}
              placeholder="Brico, Colruyt, Bpost…"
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
                    background: mTauxTva === t ? C.ink : C.paper,
                    color: mTauxTva === t ? "#fff" : C.ink,
                  }}
                >
                  {t} %
                </button>
              ))}
            </div>
          </Champ>
          <button
            onClick={ajouterManuel}
            disabled={!mMarchand || !(parseFloat(String(mMontant).replace(",", ".")) > 0)}
            className="nt-action w-full rounded-2xl py-3.5 font-medium"
            style={{
              background: !mMarchand || !(parseFloat(String(mMontant).replace(",", ".")) > 0) ? C.line : C.ink,
              color: !mMarchand || !(parseFloat(String(mMontant).replace(",", ".")) > 0) ? C.muted : "#fff",
            }}
          >
            Ajouter
          </button>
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
                    background: modeRdv === "telephone" ? C.ink : C.paper,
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
                    background: modeRdv === "visio" ? C.ink : C.paper,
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
                            background: creneauChoisi?.id === c.id ? C.ink : C.surface,
                            color: creneauChoisi?.id === c.id ? "#fff" : C.ink,
                            border: `1px solid ${creneauChoisi?.id === c.id ? C.ink : C.line}`,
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
                background: creneauChoisi ? C.ink : C.line,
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
            style={{ bottom: 84, background: C.ink, color: "#fff" }}
            role="status"
          >
            <Check size={16} style={{ color: C.marker }} />
            <span className="text-sm">{toast}</span>
          </div>
        )}
    </>
  );
}

/* ---------------------------- écran : profil simplifié -------------------- */

function Simplifie({ sousProfil, onChangerProfil, onDeconnecter, comptable, prenom, nombreBiens = 0 }) {
  const prenomAffiche = prenom || "Toi";
  const profil = PROFILS_SIMPLIFIES[sousProfil];
  const docsInit = useMemo(() => {
    const base = [...profil.docs, ...DOCS_COMMUNS];
    // Si la personne a aussi des biens en location, on ajoute les documents propres
    // à la fiscalité immobilière (hors avertissement-extrait de rôle, déjà dans DOCS_COMMUNS).
    const docsBiens = nombreBiens > 0 ? DOCS_BAILLEUR.filter((d) => d.id !== "bail-1") : [];
    return [...base, ...docsBiens].map((d) => ({ ...d, statut: d.statutInit }));
  }, [sousProfil, nombreBiens]);
  const [docs, setDocs] = useState(docsInit);
  const [toast, setToast] = useState(null);
  const [sheetDoc, setSheetDoc] = useState(null);
  const [scanEtat, setScanEtat] = useState("lecture");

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
    setSheetDoc(doc);
    setScanEtat("lecture");
    setTimeout(() => setScanEtat("resultat"), 1400);
  };

  const confirmerEnvoi = () => {
    setDocs(docs.map((d) => (d.id === sheetDoc.id ? { ...d, statut: "envoyé" } : d)));
    setToast(
      comptable?.type === "autre"
        ? `${sheetDoc.nom} envoyé à ${comptable.nom || comptable.email}`
        : `${sheetDoc.nom} envoyé à ton comptable`
    );
    setSheetDoc(null);
  };

  const envoyerDossier = () => {
    setToast(
      comptable?.type === "autre"
        ? `Dossier complet envoyé à ${comptable.nom || comptable.email}`
        : "Dossier complet partagé avec ton comptable"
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
    setToast(`RDV ${mode === "visio" ? "visio" : "téléphonique"} confirmé le ${jourLong(creneauChoisi.date)} à ${creneauChoisi.heure}`);
  };

  const annulerRdv = () => {
    setRdv(null);
    setSheetRdv(false);
    setToast("Rendez-vous annulé");
  };

  return (
    <>
      <main className="px-4 md:px-10 pt-6 pb-16 max-w-2xl mx-auto">
        <div className="flex items-start justify-between mb-1">
          <div className="nt-display text-lg" style={{ color: C.ink }}>
            netto
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onChangerProfil} className="text-sm" style={{ color: C.muted }}>
              Changer de profil
            </button>
            <button onClick={onDeconnecter} className="text-sm" style={{ color: C.muted }}>
              Se déconnecter
            </button>
          </div>
        </div>

        <Titre eyebrow={profil.label}>Salut {prenomAffiche}</Titre>

        <PremiumZone
          titreBouton="Passer en Premium"
          sousTitre="Messagerie, conseils et résumés avec ton comptable"
        />

        {comptable?.type === "autre" ? (
          <Carte className="p-4 mb-5 flex items-center gap-3">
            <div className="rounded-xl p-2 shrink-0" style={{ background: C.paper }}>
              <Mail size={16} style={{ color: C.ink }} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
                Envoyé à {comptable.nom || "ton comptable"}
              </div>
              <div className="text-xs truncate" style={{ color: C.muted }}>
                {[comptable.email, comptable.telephone].filter(Boolean).join(" · ")}
              </div>
            </div>
          </Carte>
        ) : rdv ? (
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
                  RDV {rdv.mode === "visio" ? "visio" : "téléphonique"} confirmé
                </div>
                <div className="text-xs truncate" style={{ color: C.muted }}>
                  {jourLong(rdv.date)} à {rdv.heure}
                </div>
              </div>
            </div>
            <button onClick={ouvrirRdv} className="text-xs shrink-0 underline underline-offset-2" style={{ color: C.muted }}>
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
                  Prendre rendez-vous
                </div>
                <div className="text-xs" style={{ color: C.muted }}>
                  Par téléphone ou en visio, pour faire ta déclaration ensemble.
                </div>
              </div>
            </div>
            <button
              onClick={ouvrirRdv}
              className="nt-action w-full rounded-xl py-2.5 text-sm font-medium"
              style={{ background: C.ink, color: "#fff" }}
            >
              Choisir un créneau
            </button>
          </Carte>
        )}

        {nombreBiens > 0 && <BiensSection nombreBiens={nombreBiens} />}

        <Carte className="p-4 mb-5 flex items-center justify-between gap-3">
          <div>
            <div className="font-medium text-sm" style={{ color: C.ink }}>
              {obligatoiresPrets} / {obligatoires.length} documents obligatoires envoyés
            </div>
            <div className="text-xs mt-0.5" style={{ color: C.muted }}>
              {tousPrets
                ? "Ton comptable peut vérifier ton dossier."
                : "Encore quelques pièces à fournir."}
            </div>
          </div>
          <div
            className="rounded-full flex items-center justify-center shrink-0"
            style={{
              width: 40,
              height: 40,
              background: tousPrets ? "#E4F1EB" : C.paper,
              color: tousPrets ? C.mine : C.muted,
            }}
          >
            {tousPrets ? <Check size={18} /> : <Clock size={18} />}
          </div>
        </Carte>

        <div className="space-y-2 mb-6">
          {docs.map((d) => (
            <Carte key={d.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="font-medium text-sm truncate" style={{ color: C.ink }}>
                      {d.nom}
                    </div>
                    {!d.obligatoire && (
                      <span className="text-xs shrink-0" style={{ color: C.muted }}>
                        optionnel
                      </span>
                    )}
                  </div>
                  <div className="text-xs mt-1" style={{ color: C.muted }}>
                    {d.aide}
                  </div>
                </div>
                <div className="shrink-0">
                  <Pastille statut={d.statut} />
                </div>
              </div>
              {d.statut !== "validé" && (
                <button
                  onClick={() => ouvrirScan(d)}
                  className="nt-action mt-3 w-full rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-2"
                  style={{ background: C.paper, color: C.ink }}
                >
                  <Camera size={15} />
                  {d.statut === "à fournir" ? "Photographier ce document" : "Renvoyer une photo"}
                </button>
              )}
            </Carte>
          ))}
        </div>

        <button
          onClick={envoyerDossier}
          disabled={!tousPrets}
          className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
          style={{
            background: tousPrets ? C.ink : C.line,
            color: tousPrets ? "#fff" : C.muted,
          }}
        >
          <Send size={16} />{" "}
          {comptable?.type === "autre" ? `Envoyer à ${comptable.nom || "mon comptable"}` : "Envoyer le dossier à mon comptable"}
        </button>

        <p className="text-xs mt-4 leading-relaxed" style={{ color: C.muted }}>
          Ton comptable vérifie chaque document reçu — tu n'as rien à catégoriser ni à calculer.
        </p>
      </main>

      <Sheet open={!!sheetDoc} onClose={() => setSheetDoc(null)} titre={sheetDoc?.nom || "Document"}>
        {scanEtat === "lecture" ? (
          <div className="py-14 flex flex-col items-center gap-3">
            <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
            <div className="text-sm" style={{ color: C.muted }}>
              Lecture du document…
            </div>
          </div>
        ) : (
          sheetDoc && (
            <div>
              <div className="rounded-2xl p-5 mb-4" style={{ background: C.paper }}>
                <div className="nt-eyebrow mb-3" style={{ color: C.muted }}>
                  Document lu
                </div>
                <div className="nt-display text-lg mb-2" style={{ color: C.ink }}>
                  {sheetDoc.nom}
                </div>
                <div className="flex items-center gap-1.5 text-sm" style={{ color: C.mine }}>
                  <Check size={15} /> Lisible, prêt à être envoyé
                </div>
              </div>
              <p className="text-sm mb-4" style={{ color: C.muted }}>
                Vérifie juste que la photo est nette. Ton comptable la valide ensuite de son
                côté.
              </p>
              <button
                onClick={confirmerEnvoi}
                className="nt-action w-full rounded-2xl py-3.5 font-medium flex items-center justify-center gap-2"
                style={{ background: C.ink, color: "#fff" }}
              >
                <Send size={16} /> Envoyer à mon comptable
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
                  background: mode === "telephone" ? C.ink : C.paper,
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
                  background: mode === "visio" ? C.ink : C.paper,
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
                          background: creneauChoisi?.id === c.id ? C.ink : C.surface,
                          color: creneauChoisi?.id === c.id ? "#fff" : C.ink,
                          border: `1px solid ${creneauChoisi?.id === c.id ? C.ink : C.line}`,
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
              background: creneauChoisi ? C.ink : C.line,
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
          style={{ bottom: 24, background: C.ink, color: "#fff" }}
          role="status"
        >
          <Check size={16} style={{ color: C.marker }} />
          <span className="text-sm">{toast}</span>
        </div>
      )}
    </>
  );
}

/* ---------------------------- section : biens immobiliers ------------------ */

function BiensSection({ nombreBiens }) {
  const biens = useMemo(() => BIENS_INIT.slice(0, nombreBiens), [nombreBiens]);
  const [sheetBien, setSheetBien] = useState(null);

  const statutBien = (b) => {
    if (b.statutLoyer === "en retard" || b.taxe?.statut === "en retard") return "en retard";
    if (b.taxe?.statut === "à venir") return "en attente";
    return "payée";
  };

  const loyersTotal = biens.reduce((s, b) => s + (b.loyerMensuel || 0), 0);
  const alertes = biens.filter((b) => statutBien(b) === "en retard").length;

  if (biens.length === 0) return null;

  return (
    <div>
      <Titre eyebrow={`${biens.length} bien${biens.length > 1 ? "s" : ""} en location`}>Tes biens</Titre>

      <Carte className="p-4 mb-5 flex items-center justify-between gap-3">
        <div>
          <div className="font-medium text-sm" style={{ color: C.ink }}>
            {eur(loyersTotal)} de loyers / mois
          </div>
          <div className="text-xs mt-0.5" style={{ color: C.muted }}>
            {alertes > 0
              ? `${alertes} bien${alertes > 1 ? "s" : ""} demande${alertes > 1 ? "nt" : ""} ton attention`
              : "Tout est à jour."}
          </div>
        </div>
        <div
          className="rounded-full flex items-center justify-center shrink-0"
          style={{
            width: 40,
            height: 40,
            background: alertes > 0 ? "#F7E5E2" : "#E4F1EB",
            color: alertes > 0 ? C.alert : C.mine,
          }}
        >
          {alertes > 0 ? <AlertTriangle size={18} /> : <Check size={18} />}
        </div>
      </Carte>

      <div className="space-y-2 mb-6">
        {biens.map((b) => (
          <Carte key={b.id} className="p-4 cursor-pointer" onClick={() => setSheetBien(b)}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-sm truncate" style={{ color: C.ink }}>
                  {b.nom}
                </div>
                <div className="text-xs mt-0.5 truncate" style={{ color: C.muted }}>
                  {GESTION_LABEL[b.gestion]}
                  {b.plateforme ? ` · ${b.plateforme.nom}` : ""}
                  {b.credit ? " · crédit en cours" : ""}
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <Pastille statut={statutBien(b)} />
                <ChevronRight size={16} style={{ color: C.muted }} />
              </div>
            </div>
          </Carte>
        ))}
      </div>

      <Sheet open={!!sheetBien} onClose={() => setSheetBien(null)} titre={sheetBien?.nom || "Bien"}>
        {sheetBien && (
          <div className="space-y-4">
            <div>
              <div className="text-sm" style={{ color: C.muted }}>
                {sheetBien.adresse}
              </div>
            </div>

            <Carte className="p-4">
              <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                Gestion
              </div>
              <div className="text-sm font-medium mb-1" style={{ color: C.ink }}>
                {GESTION_LABEL[sheetBien.gestion]}
              </div>
              {sheetBien.contact && (
                <div className="text-xs" style={{ color: C.muted }}>
                  {sheetBien.contact.nom} · {sheetBien.contact.telephone} · {sheetBien.contact.email}
                </div>
              )}
              {sheetBien.loyerMensuel && (
                <div className="flex items-center justify-between mt-3 pt-3" style={{ borderTop: `1px solid ${C.line}` }}>
                  <span className="text-sm" style={{ color: C.muted }}>
                    Loyer mensuel
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="nt-mono text-sm" style={{ color: C.ink }}>
                      {eur(sheetBien.loyerMensuel)}
                    </span>
                    <Pastille statut={sheetBien.statutLoyer} />
                  </span>
                </div>
              )}
            </Carte>

            {sheetBien.credit && (
              <Carte className="p-4">
                <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                  Crédit hypothécaire
                </div>
                <div className="flex justify-between text-sm mb-1.5">
                  <span style={{ color: C.muted }}>Restant dû</span>
                  <span className="nt-mono" style={{ color: C.ink }}>
                    {eur(sheetBien.credit.montantRestant)}
                  </span>
                </div>
                <div className="flex justify-between text-sm mb-1.5">
                  <span style={{ color: C.muted }}>Mensualité</span>
                  <span className="nt-mono" style={{ color: C.ink }}>
                    {eur(sheetBien.credit.mensualite)}
                  </span>
                </div>
                <div className="flex justify-between text-sm mb-1.5">
                  <span style={{ color: C.muted }}>Taux</span>
                  <span className="nt-mono" style={{ color: C.ink }}>
                    {sheetBien.credit.taux} %
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span style={{ color: C.muted }}>Fin prévue</span>
                  <span className="nt-mono" style={{ color: C.ink }}>
                    {sheetBien.credit.echeance}
                  </span>
                </div>
              </Carte>
            )}

            <Carte className="p-4">
              <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                Précompte immobilier
              </div>
              <div className="flex items-center justify-between">
                <span className="nt-mono text-sm" style={{ color: C.ink }}>
                  {eur(sheetBien.taxe.montant)}
                </span>
                <Pastille statut={sheetBien.taxe.statut} />
              </div>
              <div className="text-xs mt-1" style={{ color: C.muted }}>
                Échéance {jour(sheetBien.taxe.echeance)}
              </div>
            </Carte>

            {sheetBien.plateforme && (
              <Carte className="p-4">
                <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
                  Réservations {sheetBien.plateforme.nom}
                </div>
                <div className="space-y-2">
                  {sheetBien.plateforme.reservations.map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-sm">
                      <div className="min-w-0">
                        <div className="truncate" style={{ color: C.ink }}>
                          {r.client}
                        </div>
                        <div className="text-xs" style={{ color: C.muted }}>
                          {jour(r.arrivee)} → {jour(r.depart)}
                        </div>
                      </div>
                      <span className="nt-mono shrink-0" style={{ color: C.ink }}>
                        {eur(r.montant)}
                      </span>
                    </div>
                  ))}
                </div>
              </Carte>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

/* ---------------------------- application -------------------------- */

export default function App() {
  const [etape, setEtape] = useState("auth");
  const [utilisateur, setUtilisateur] = useState(null);
  const [profilType, setProfilType] = useState(null);
  const [sousProfil, setSousProfil] = useState(null);
  const [nombreBiens, setNombreBiens] = useState(0);
  const [comptable, setComptable] = useState(null);

  const seConnecter = (u) => {
    setUtilisateur(u);
    setEtape("profil");
  };

  const choisirProfil = (type) => {
    setProfilType(type);
    setEtape(type === "simplifie" ? "sousProfil" : "logement");
  };

  const choisirSousProfil = (cle) => {
    setSousProfil(cle);
    setEtape("logement");
  };

  const choisirLogement = (n) => {
    setNombreBiens(n);
    setEtape("comptable");
  };

  const retourLogement = () => {
    setEtape(profilType === "simplifie" ? "sousProfil" : "profil");
  };

  const choisirComptable = (c) => {
    setComptable(c);
    setEtape(profilType === "independant" ? "independant" : "simplifie");
  };

  const retourComptable = () => {
    setEtape("logement");
  };

  const changerProfil = () => {
    setEtape("profil");
    setProfilType(null);
    setSousProfil(null);
    setNombreBiens(0);
    setComptable(null);
  };

  const seDeconnecter = () => {
    setEtape("auth");
    setUtilisateur(null);
    setProfilType(null);
    setSousProfil(null);
    setNombreBiens(0);
    setComptable(null);
  };

  return (
    <Coquille>
      {etape === "auth" && <Connexion onConnecte={seConnecter} />}
      {etape === "profil" && <ChoixProfil onChoisir={choisirProfil} onDeconnecter={seDeconnecter} />}
      {etape === "sousProfil" && (
        <ChoixSousProfil onChoisir={choisirSousProfil} onRetour={changerProfil} />
      )}
      {etape === "logement" && (
        <ChoixLogement onChoisir={choisirLogement} onRetour={retourLogement} />
      )}
      {etape === "comptable" && (
        <ChoixComptable onChoisir={choisirComptable} onRetour={retourComptable} />
      )}
      {etape === "independant" && (
        <Independant
          onChangerProfil={changerProfil}
          onDeconnecter={seDeconnecter}
          comptable={comptable}
          prenom={utilisateur?.nom}
          nombreBiens={nombreBiens}
        />
      )}
      {etape === "simplifie" && (
        <Simplifie
          sousProfil={sousProfil}
          onChangerProfil={changerProfil}
          onDeconnecter={seDeconnecter}
          comptable={comptable}
          prenom={utilisateur?.nom}
          nombreBiens={nombreBiens}
        />
      )}
    </Coquille>
  );
}
