// @ts-check
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const Y = 2025; // exercice d'imposition 2025 — revenus 2024
const T = ["ipp.test.js"];

export const IPP_RULES = [
  // ---------------------------------------------------------------- barèmes
  defineRule({
    id: "IPP_BAREME_PROGRESSIF", domain: "IPP", category: "bareme", taxYear: Y,
    rule: "L'impôt de base se calcule par tranches de revenu imposable, de 25 % à 50 %.",
    calculation: {
      formula: "somme(tranche × taux)",
      params: { brackets: [{ upTo: 15820, rate: 0.25 }, { upTo: 27920, rate: 0.4 }, { upTo: 48320, rate: 0.45 }, { upTo: Infinity, rate: 0.5 }] },
    },
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Barème progressif"), src("SOL_1102", "Ex. 2.1 à 2.4")], tests: T,
    conflicts: ["CONFLICT_IPP_TAUX_MINIMUM"],
  }),
  defineRule({
    id: "IPP_BAREME_QUOTITE_EXEMPTEE", domain: "IPP", category: "bareme", taxYear: Y,
    rule: "La réduction liée aux quotités exemptées se calcule avec un barème propre (25 % à 50 %).",
    calculation: {
      formula: "RIQE = somme(tranche de QE × taux)",
      params: { brackets: [{ upTo: 11120, rate: 0.25 }, { upTo: 15820, rate: 0.3 }, { upTo: 26360, rate: 0.4 }, { upTo: 48320, rate: 0.45 }, { upTo: Infinity, rate: 0.5 }] },
    },
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("IPP_II", "Barème des quotités exemptées", "Bornes différentes du barème progressif — à confirmer"), src("SOL_0403", "Ex. 3 à 5")], tests: T,
  }),
  defineRule({
    id: "IPP_TAXE_COMMUNALE", domain: "IPP", category: "bareme", taxYear: null,
    rule: "Une taxe communale s'ajoute, en pourcentage de l'impôt, selon la commune de résidence.",
    calculation: { formula: "impôt × taux communal", params: { exampleRate: 0.075, defaultAssumption: 0.07 } },
    conditions: ["Taux fixé par la commune de résidence au 1er janvier de l'exercice"],
    exceptions: ["Certaines communes n'appliquent pas de taxe communale"],
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_I", "Taxe communale")], tests: T,
  }),
  defineRule({
    id: "IPP_OBLIGATION_DECLARATION", domain: "IPP", category: "declaration", taxYear: Y,
    rule: "Une déclaration est due si les revenus dépassent le seuil annuel.",
    calculation: { formula: "revenus > seuil", params: { threshold: 10570 } },
    confidence: "HIGH", sourceInternal: [src("IPP_I", "La déclaration au fisc")], tests: T,
  }),
  defineRule({
    id: "IPP_DELAIS_DECLARATION", domain: "IPP", category: "declaration", taxYear: Y,
    rule: "Déclaration papier au 30 juin, en ligne au 15 juillet, déclarations complexes au 16 octobre ; paiement 2 mois après l'avertissement-extrait de rôle ; réclamation dans l'année.",
    calculation: { formula: "dates", params: { paper: "2025-06-30", online: "2025-07-15", complex: "2025-10-16", paymentDelayMonths: 2, claimDelayYears: 1 } },
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Délai de rentrée")], tests: T,
  }),

  // ------------------------------------------------------ frais professionnels
  defineRule({
    id: "IPP_FORFAIT_SALARIE", domain: "IPP", category: "frais_professionnels", taxYear: Y,
    rule: "Frais forfaitaires des salariés : 30 % de la rémunération imposable, plafonnés.",
    taxpayerTypes: ["salarie"],
    calculation: { formula: "min(30 % × rémunération, plafond)", params: { rate: 0.3, cap: 5750 } },
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Frais forfaitaires — salariés"), src("SOL_1102", "Ex. 2.1 a"), src("SOL_0403", "Ex. 3-4")], tests: T,
  }),
  defineRule({
    id: "IPP_FORFAIT_BENEFICE", domain: "IPP", category: "frais_professionnels", taxYear: Y,
    rule: "Frais forfaitaires sur bénéfices : 30 % du bénéfice, plafonnés.",
    taxpayerTypes: ["independant"],
    calculation: { formula: "min(30 % × bénéfice, plafond)", params: { rate: 0.3, cap: 5930 } },
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("IPP_I", "Salariés et titulaires de bénéfices", "Plafond cité sans exemple chiffré")], tests: T,
  }),
  defineRule({
    id: "IPP_FORFAIT_PROFITS", domain: "IPP", category: "frais_professionnels", taxYear: Y,
    rule: "Frais forfaitaires sur profits (professions libérales) : barème dégressif par tranche, plafonné.",
    taxpayerTypes: ["profession_liberale"],
    calculation: {
      formula: "somme(tranche × taux), plafond",
      params: { brackets: [{ upTo: 7310, rate: 0.287 }, { upTo: 14520, rate: 0.1 }, { upTo: 24160, rate: 0.05 }, { upTo: 82461, rate: 0.03 }], cap: 5050 },
    },
    conditions: ["Base : profits diminués des cotisations sociales"],
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Professions libérales"), src("SOL_1102", "Ex. 2.1 b-c"), src("SOL_0403", "Ex. 5")], tests: T,
  }),
  defineRule({
    id: "IPP_FORFAIT_DIRIGEANT", domain: "IPP", category: "frais_professionnels", taxYear: Y,
    rule: "Frais forfaitaires des dirigeants d'entreprise : 3 % des rémunérations, plafonnés.",
    taxpayerTypes: ["dirigeant"],
    calculation: { formula: "min(3 % × rémunération, plafond)", params: { rate: 0.03, cap: 3030 } },
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Dirigeants d'entreprise"), src("SOL_1102", "Ex. 2.2")], tests: T,
  }),
  defineRule({
    id: "IPP_FORFAIT_LONGS_DEPLACEMENTS", domain: "IPP", category: "frais_professionnels", taxYear: Y,
    rule: "Un forfait complémentaire s'ajoute si le trajet domicile-travail atteint 75 km.",
    taxpayerTypes: ["salarie"],
    calculation: { formula: "palier selon distance", params: { tiers: [{ fromKm: 75, toKm: 100, amount: 75 }, { fromKm: 101, toKm: 125, amount: 125 }, { fromKm: 126, toKm: Infinity, amount: 175 }] } },
    conditions: ["Distance au 1er janvier de l'exercice", "Uniquement avec les frais forfaitaires"],
    exceptions: ["Perdu en cas de frais réels"],
    confidence: "MEDIUM", sourceInternal: [src("IPP_I", "Forfait complémentaire pour longs déplacements"), src("SOL_1102", "Ex. 2.2 (appliqué à un gérant)")], tests: T,
    conflicts: ["CONFLICT_LONGS_DEPLACEMENTS_DIRIGEANT"],
  }),
  defineRule({
    id: "IPP_FRAIS_REELS", domain: "IPP", category: "frais_professionnels", taxYear: null,
    rule: "Les frais réels sont admis s'ils sont liés à l'activité, déduits au prorata de l'usage professionnel, payés pendant l'année et justifiés.",
    conditions: ["inhérents à l'activité", "prorata professionnel", "payés pendant l'année des revenus", "preuve disponible"],
    exceptions: ["Salariés et dirigeants : le forfait s'applique d'office s'il est plus élevé", "Professions libérales : pas de bascule automatique vers le forfait"],
    calculation: { formula: "somme(frais × usage pro)", params: { autoMaxFor: ["salarie", "dirigeant"] } },
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Les frais réels"), src("SOL_1102", "Ex. 2.3-2.4")], tests: T,
  }),
  defineRule({
    id: "IPP_REMPLACEMENT_FRAIS_REELS_SEULS", domain: "IPP", category: "frais_professionnels", taxYear: null,
    rule: "Les revenus de remplacement ne donnent pas droit au forfait : seuls les frais réels sont possibles.",
    taxpayerTypes: ["remplacement"],
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Les frais forfaitaires")], tests: T,
  }),

  // --------------------------------------------------------- situation familiale
  defineRule({
    id: "IPP_IMPOSITION_COMMUNE", domain: "IPP", category: "famille", taxYear: Y,
    rule: "Mariés et cohabitants légaux font une déclaration commune à partir de l'année qui suit le mariage ou la cohabitation.",
    exceptions: ["Année du mariage, du divorce, du décès : imposition isolée", "Cohabitants de fait : deux isolés"],
    confidence: "HIGH", sourceInternal: [src("IPP_II", "Imposition commune / de l'isolé")], tests: T,
  }),
  defineRule({
    id: "IPP_QUOTIENT_CONJUGAL", domain: "IPP", category: "famille", taxYear: Y,
    rule: "En déclaration commune, si un partenaire a moins de 30 % des revenus professionnels du ménage, 30 % lui sont attribués, dans la limite d'un plafond.",
    calculation: { formula: "attribution = min(30 % × total − revenu faible, plafond)", params: { share: 0.3, cap: 13050 } },
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("IPP_II", "Le quotient conjugal", "Non appliqué dans l'exercice chiffré de contribuable marié")], tests: T,
  }),
  defineRule({
    id: "IPP_QUOTITE_EXEMPTEE", domain: "IPP", category: "quotites", taxYear: Y,
    rule: "Une quotité de revenu est exemptée d'impôt, majorée selon les enfants et personnes à charge.",
    calculation: {
      formula: "QE = base + suppléments",
      params: {
        base: 10570, children: [0, 1920, 4950, 11090, 17940], perChildAbove4: 6850,
        dependent65: 5770, singleParent: 1920, childUnder3: 720, disabledTaxpayer: 1920, spouseLowIncomeThreshold: 3980,
      },
    },
    conditions: ["Enfant de moins de 3 ans : seulement sans déduction des frais de garde", "Enfant handicapé compte pour deux"],
    confidence: "HIGH", sourceInternal: [src("IPP_II", "Les quotités exemptées"), src("SOL_0403", "Ex. 3 à 5")], tests: T,
  }),
  defineRule({
    id: "IPP_COPARENTE", domain: "IPP", category: "quotites", taxYear: Y,
    rule: "En coparenté fiscale, les suppléments pour enfants sont partagés en deux ; chaque parent garde le complément isolé.",
    conditions: ["autorité parentale partagée", "hébergement égalitaire", "ménages distincts", "convention ou décision judiciaire"],
    confidence: "HIGH", sourceInternal: [src("IPP_II", "Régime de la co-parenté"), src("SOL_0403", "Ex. 4")], tests: T,
  }),
  defineRule({
    id: "IPP_CREDIT_IMPOT_ENFANT", domain: "IPP", category: "quotites", taxYear: Y,
    rule: "La partie de la quotité pour enfants non utilisée devient un crédit d'impôt remboursable, plafonné par enfant.",
    calculation: { formula: "min(RIQE − IB, plafond × enfants)", params: { capPerChild: 550 } },
    confidence: "MEDIUM", sourceInternal: [src("IPP_II", "Crédit d'impôt pour enfants"), src("SOL_0104", "Ex. 2")], tests: T,
  }),
  defineRule({
    id: "IPP_PERSONNE_A_CHARGE", domain: "IPP", category: "personnes_a_charge", taxYear: Y,
    rule: "Une personne est à charge si elle fait partie du ménage au 1er janvier, a des ressources nettes sous le plafond et n'a pas reçu de rémunération déductible du contribuable.",
    calculation: {
      formula: "ressources nettes = (brut − exonérations) × 80 %",
      params: { netCap: 9112.5, flatDeduction: 0.2, exemptions: { student: 3310, childAlimony: 3980, elderlyPension: 32040 } },
    },
    exceptions: ["Le conjoint n'est jamais à charge", "Frères et sœurs ne peuvent être mutuellement à charge", "Parents cohabitants de fait : le chef de ménage prend les enfants"],
    confidence: "HIGH", sourceInternal: [src("IPP_II", "Conditions pour être fiscalement à charge"), src("SOL_0403", "Ex. 1, 2, 4")], tests: T,
  }),

  // --------------------------------------------------------- revenus immobiliers
  defineRule({
    id: "IPP_RC_INDEXATION", domain: "IPP", category: "immobilier", taxYear: Y,
    rule: "Le revenu cadastral est indexé chaque année ; on déclare le RC non indexé.",
    calculation: { formula: "RC × coefficient", params: { coefficient: 2.1763 } },
    confidence: "HIGH", sourceInternal: [src("IPP_III", "Indexation annuelle")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_HABITATION_PROPRE", domain: "IPP", category: "immobilier", taxYear: null,
    rule: "Le revenu cadastral de l'habitation propre est exonéré et ne doit plus être déclaré.",
    exceptions: ["Partie utilisée pour la profession", "Partie occupée par des tiers au ménage"],
    confidence: "HIGH", sourceInternal: [src("IPP_III", "Exonération pour habitation propre")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_PRIVE_OU_NON_LOUE", domain: "IPP", category: "immobilier", taxYear: Y,
    rule: "Bien bâti non loué (hors habitation propre) ou loué à un particulier pour usage privé : base = RC indexé majoré de 40 %. Non bâti : RC indexé.",
    calculation: { formula: "RC × coef × 1,4 (bâti) | RC × coef (non bâti)", params: { builtMarkup: 1.4 } },
    confidence: "HIGH", sourceInternal: [src("IPP_III", "Détermination de la base imposable")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_LOUE_PRO", domain: "IPP", category: "immobilier", taxYear: Y,
    rule: "Bien loué pour un usage professionnel : base = le plus élevé du loyer net et du RC indexé majoré.",
    calculation: {
      formula: "max(loyer brut − charges, RC indexé × 1,4) ; charges bâti = min(40 % loyer, 2/3 × RC × revalorisation) ; non bâti : 10 %",
      params: { builtChargeRate: 0.4, revaluation: 5.46, unbuiltChargeRate: 0.1 },
    },
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_III", "Immeubles donnés en location dans d'autres circonstances")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_MEUBLE", domain: "IPP", category: "immobilier", taxYear: null,
    rule: "Location meublée : 60 % du loyer pour l'immeuble, 40 % pour le mobilier ; la partie mobilière est imposée après 50 % de frais forfaitaires, à 30 %.",
    calculation: { formula: "mobilier = loyer × 40 % × 50 % → × 30 %", params: { buildingShare: 0.6, furnitureShare: 0.4, furnitureCharges: 0.5, furnitureRate: 0.3 } },
    exceptions: ["Répartition différente prévue dans le bail"],
    confidence: "HIGH", sourceInternal: [src("IPP_III", "Location d'un bien meublé"), src("IPP_IV", "Location de meubles — exemples a et b")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_PRORATA", domain: "IPP", category: "immobilier", taxYear: null,
    rule: "Achat, vente ou changement d'affectation en cours d'année : RC au prorata des jours ; indivision : à hauteur de la quote-part.",
    calculation: { formula: "RC × jours détenus / jours de l'année × quote-part", params: {} },
    confidence: "HIGH", sourceInternal: [src("IPP_III", "Achat ou vente en cours d'année ; Indivision")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_IMPRODUCTIVITE", domain: "IPP", category: "immobilier", taxYear: null,
    rule: "Un bien resté totalement inoccupé et improductif au moins 90 jours donne droit à un RC réduit.",
    calculation: { formula: "RC × jours productifs / jours de l'année", params: { minDays: 90 } },
    confidence: "MEDIUM", sourceInternal: [src("IPP_III", "Réduction pour improductivité")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_ETRANGER", domain: "IPP", category: "immobilier", taxYear: null,
    rule: "Bien à l'étranger : même base (RC) ; exonéré avec réserve de progressivité s'il existe une convention, sinon réduction d'impôt de 50 %.",
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_III", "Biens immobiliers à l'étranger")], tests: T,
  }),
  defineRule({
    id: "IPP_PRECOMPTE_IMMOBILIER", domain: "IPP", category: "immobilier", taxYear: null,
    rule: "Le précompte immobilier est un impôt régional sur le RC indexé, majoré des additionnels provinciaux et communaux.",
    calculation: { formula: "RC indexé × taux régional × (1 + additionnels)", params: { regional: { flandre: 0.0397, wallonie: 0.0125, bruxelles: 0.0125 } } },
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_III", "Le précompte immobilier")], tests: T,
  }),
  defineRule({
    id: "IPP_IMMO_LOYER_SOCIETE_DIRIGEANT", domain: "IPP", category: "immobilier", taxYear: Y,
    rule: "Loyer payé par sa propre société : la partie qui dépasse 5/3 du RC revalorisé est requalifiée en revenu professionnel.",
    calculation: { formula: "excédent = loyer − 5/3 × RC × revalorisation", params: { factor: 5 / 3, revaluation: 5.46 } },
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_III", "Cas spécifique 2 : bien loué à sa propre entreprise")], tests: T,
  }),

  // ---------------------------------------------------------- revenus mobiliers
  defineRule({
    id: "IPP_PRECOMPTE_MOBILIER", domain: "IPP", category: "mobilier", taxYear: Y,
    rule: "Précompte mobilier libératoire de 30 % en règle générale, taux réduits possibles (20 %, 15 %, 5 %).",
    calculation: { formula: "brut × taux", params: { general: 0.3, reduced: [0.2, 0.15, 0.05] } },
    conditions: ["Revenus encaissés en Belgique avec retenue : déclaration facultative", "Sans retenue : déclaration obligatoire"],
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Le système intérieur belge"), src("SOL_0104", "Ex. 2 à 4")], tests: T,
  }),
  defineRule({
    id: "IPP_EXONERATION_DIVIDENDES", domain: "IPP", category: "mobilier", taxYear: Y,
    rule: "La première tranche de dividendes est exonérée : le précompte correspondant est remboursé via la déclaration.",
    calculation: { formula: "remboursement = min(dividendes, seuil) × 30 %", params: { threshold: 833, rate: 0.3 } },
    exceptions: ["Dividendes de fonds de placement", "Intérêts requalifiés", "Boni de liquidation"],
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Exonération fiscale sur la première tranche de dividendes"), src("SOL_0104", "Ex. 2 à 4")], tests: T,
  }),
  defineRule({
    id: "IPP_EPARGNE_REGLEMENTEE", domain: "IPP", category: "mobilier", taxYear: Y,
    rule: "Les intérêts d'épargne réglementée sont exonérés jusqu'à un plafond par personne ; au-delà, taxés à 15 %.",
    calculation: { formula: "(intérêts − exonération) × 15 %", params: { exemption: 1020, rate: 0.15 } },
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("IPP_IV", "Pages 3 et 5 — deux plafonds différents"), src("SOL_0104", "Ex. 4 (1.020 € utilisé)")], tests: T,
    conflicts: ["CONFLICT_EPARGNE_REGLEMENTEE_PLAFOND"],
  }),
  defineRule({
    id: "IPP_GLOBALISATION_MOBILIER", domain: "IPP", category: "mobilier", taxYear: null,
    rule: "Les revenus mobiliers déclarés sont imposés distinctement, ou globalement si c'est plus avantageux ; le précompte retenu est imputé et remboursable.",
    calculation: { formula: "brut = net × 100 / (100 − taux) ; imputation = brut − net", params: {} },
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Revenus dont la déclaration est facultative"), src("SOL_0104", "Ex. 2 à 4")], tests: T,
  }),
  defineRule({
    id: "IPP_DROITS_AUTEUR", domain: "IPP", category: "mobilier", taxYear: Y,
    rule: "Droits d'auteur : revenu mobilier taxé à 15 % jusqu'au plafond, après frais réels ou forfait dégressif ; l'excédent devient revenu professionnel.",
    calculation: { formula: "(brut − forfait) × 15 %", params: { cap: 73070, rate: 0.15, charges: [{ upTo: 19480, rate: 0.5 }, { upTo: 38970, rate: 0.25 }, { upTo: Infinity, rate: 0 }] } },
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("IPP_IV", "Droits d'auteur et droits voisins"), src("SOL_0104", "Ex. 1")], tests: T,
    conflicts: ["CONFLICT_DROITS_AUTEUR_TAUX_TRANCHE"],
  }),
  defineRule({
    id: "IPP_RENTE_VIAGERE", domain: "IPP", category: "mobilier", taxYear: null,
    rule: "Rente viagère avec abandon de capital : revenu forfaitaire de 3 % du capital abandonné, taxé à 30 %.",
    calculation: { formula: "capital × 3 % × prorata mois", params: { rate: 0.03, taxRate: 0.3 } },
    exceptions: ["Rien à déclarer si le bien est affecté à l'habitation du débirentier"],
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Rentes viagères ou temporaires")], tests: T,
  }),
  defineRule({
    id: "IPP_DIVIDENDE_ETRANGER", domain: "IPP", category: "mobilier", taxYear: null,
    rule: "Dividende étranger : l'impôt étranger est retenu d'abord, le taux belge s'applique au solde.",
    calculation: { formula: "pression = (brut × tE + brut × (1 − tE) × tB) / brut", params: {} },
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Participations étrangères"), src("SOL_0104", "Ex. 5")], tests: T,
  }),

  // ------------------------------------------------------------ revenus divers
  defineRule({
    id: "IPP_RENTE_ALIMENTAIRE", domain: "IPP", category: "divers", taxYear: null,
    rule: "Les rentes alimentaires reçues sont imposables à 80 % ; celles destinées à un enfant se déclarent au nom de l'enfant.",
    calculation: { formula: "montant × 80 %", params: { taxableShare: 0.8 } },
    confidence: "HIGH", sourceInternal: [src("IPP_V", "Les rentes alimentaires")], tests: T,
  }),
  defineRule({
    id: "IPP_RENTE_CAPITALISEE", domain: "IPP", category: "divers", taxYear: null,
    rule: "Rente alimentaire versée en capital : convertie en rente annuelle selon l'âge, imposée à 80 %, au prorata des jours la première année.",
    calculation: {
      formula: "capital × 80 % × coefficient(âge) × jours restants / jours de l'année",
      params: { coefficients: [{ maxAge: 40, rate: 0.01 }, { maxAge: 45, rate: 0.015 }, { maxAge: 50, rate: 0.02 }, { maxAge: 55, rate: 0.025 }, { maxAge: 58, rate: 0.03 }, { maxAge: 60, rate: 0.035 }, { maxAge: 62, rate: 0.04 }, { maxAge: 64, rate: 0.045 }, { maxAge: Infinity, rate: 0.05 }] },
    },
    confidence: "MEDIUM", sourceInternal: [src("IPP_V", "Rentes alimentaires capitalisées"), src("SOL_1504", "Ex. B1")], tests: T,
    conflicts: ["ANOMALY_RENTE_CAPITALISEE_ARRONDI"],
  }),
  defineRule({
    id: "IPP_SOUS_LOCATION", domain: "IPP", category: "divers", taxYear: null,
    rule: "Sous-location d'un bien non affecté à la profession : revenu net = loyers perçus − loyer principal − charges réelles, taxé à 30 % (ou globalement si plus favorable).",
    calculation: { formula: "(perçu − loyer payé − charges) × 30 %", params: { rate: 0.3 } },
    confidence: "HIGH", sourceInternal: [src("IPP_V", "Sous-location"), src("SOL_1504", "Ex. B2")], tests: T,
  }),
  defineRule({
    id: "IPP_AFFICHAGE", domain: "IPP", category: "divers", taxYear: null,
    rule: "Concession d'emplacements publicitaires : revenu moins frais réels ou forfait de 5 %, taxé à 30 %.",
    calculation: { formula: "(brut − max(frais, 5 %)) × 30 %", params: { flatCharges: 0.05, rate: 0.3 } },
    confidence: "HIGH", sourceInternal: [src("IPP_V", "Supports publicitaires"), src("SOL_1504", "Ex. B3")], tests: T,
  }),
  defineRule({
    id: "IPP_PRIX_SUBSIDES", domain: "IPP", category: "divers", taxYear: Y,
    rule: "Prix et subsides à des savants, écrivains ou artistes : première tranche exonérée, solde taxé à 16,5 %.",
    calculation: { formula: "(montant − exonération) × 16,5 %", params: { exemption: 4870, rate: 0.165 } },
    confidence: "HIGH", sourceInternal: [src("IPP_V", "Prix et subsides")], tests: T,
  }),
  defineRule({
    id: "IPP_INDEMNITES_CHERCHEURS", domain: "IPP", category: "divers", taxYear: null,
    rule: "Indemnités d'inventions attribuées à des chercheurs : 10 % de frais forfaitaires, taxées à 33 %.",
    calculation: { formula: "brut × 90 % × 33 %", params: { charges: 0.1, rate: 0.33 } },
    confidence: "HIGH", sourceInternal: [src("IPP_V", "Indemnités de chercheurs")], tests: T,
  }),
  defineRule({
    id: "IPP_ECONOMIE_COLLABORATIVE", domain: "IPP", category: "divers", taxYear: Y,
    rule: "Économie collaborative / associatif : jusqu'au plafond annuel, 20 % sur 50 % du revenu (10 % effectif) ; au-delà, tout devient professionnel.",
    calculation: { formula: "revenu ≤ plafond ? revenu × 50 % × 20 % : barème", params: { cap: 7460, charges: 0.5, rate: 0.2, maxHours: 450, maxHoursCultural: 300 } },
    confidence: "MEDIUM", sourceInternal: [src("IPP_V", "Économie collaborative"), src("SOL_1504", "Texte à trous")], tests: T,
  }),
  defineRule({
    id: "IPP_GESTION_NORMALE_PATRIMOINE", domain: "IPP", category: "divers", taxYear: null,
    rule: "Les gains de la gestion normale d'un patrimoine privé ne sont pas imposables ; la spéculation est taxée à 33 %.",
    calculation: { formula: "spéculation × 33 %", params: { speculativeRate: 0.33, volunteerAllowanceCap: 2953.37 } },
    exceptions: ["Jeux et loteries non imposables"],
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_V", "Gestion normale versus spéculation")], tests: T,
  }),
  defineRule({
    id: "IPP_PLUS_VALUE_IMMOBILIERE", domain: "IPP", category: "divers", taxYear: null,
    rule: "Plus-value sur immeuble : (prix de vente − frais) − (prix d'achat + frais réels ou 25 %) × (1 + 5 % par année entière). Bâti < 5 ans : 16,5 % ; non bâti < 5 ans : 33 %, 5 à 8 ans : 16,5 %.",
    calculation: {
      formula: "PV = A − B × (1 + 5 % × années entières)",
      params: { flatCosts: 0.25, yearlyIndex: 0.05, built: [{ maxYears: 5, rate: 0.165 }], unbuilt: [{ maxYears: 5, rate: 0.33 }, { maxYears: 8, rate: 0.165 }], donationYears: 3 },
    },
    exceptions: ["Habitation propre", "Biens de mineurs ou incapables", "Expropriation", "Héritage"],
    confidence: "MEDIUM", sourceInternal: [src("IPP_V", "Cession de biens immobiliers"), src("SOL_1504", "Ex. B4-B5")], tests: T,
    conflicts: ["CONFLICT_PLUS_VALUE_TRAVAUX"],
  }),
  defineRule({
    id: "IPP_PARTICIPATION_IMPORTANTE", domain: "IPP", category: "divers", taxYear: null,
    rule: "Cession d'une participation importante (≥ 25 %, directe et indirecte) à une société hors EEE : plus-value taxée à 16,5 %.",
    calculation: { formula: "PV × 16,5 %", params: { threshold: 0.25, rate: 0.165 } },
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("IPP_V", "Participations importantes")], tests: T,
  }),

  // ----------------------------------------------------- revenus professionnels
  defineRule({
    id: "IPP_EXONERATIONS_SALARIE", domain: "IPP", category: "professionnel", taxYear: Y,
    rule: "Certains avantages sont exonérés sous conditions (chèques-repas, éco-chèques, chèques sport/culture, cadeau de mariage, bonus salarial, PC privé).",
    taxpayerTypes: ["salarie"],
    calculation: {
      formula: "plafonds par avantage",
      params: { mealVoucherMax: 8, mealVoucherEmployerMax: 6.91, mealVoucherEmployeeMin: 1.09, ecoVoucherUnit: 10, ecoVoucherYear: 250, sportCulture: 100, weddingGift: 245, bonusCct90: 3496, pcPlan: 1070, pcPlanIncomeCap: 42090, pcPlanYears: 3 },
    },
    confidence: "HIGH", sourceInternal: [src("IPP_VI", "Avantages sociaux, plan PC privé, bonus"), src("SOL_2204", "Résumé")], tests: T,
  }),
  defineRule({
    id: "IPP_DEPLACEMENT_DOMICILE_TRAVAIL", domain: "IPP", category: "professionnel", taxYear: Y,
    rule: "Intervention de l'employeur domicile-travail exonérée : vélo par km, transports publics en totalité, autre moyen jusqu'à un plafond (uniquement avec les frais forfaitaires).",
    taxpayerTypes: ["salarie"],
    calculation: { formula: "selon le moyen de transport", params: { bikePerKm: 0.35, otherCap: 490 } },
    confidence: "HIGH", sourceInternal: [src("IPP_VI", "Intervention de l'employeur"), src("SOL_2204", "Résumé")], tests: T,
  }),
  defineRule({
    id: "IPP_BENEVOLES", domain: "IPP", category: "professionnel", taxYear: Y,
    rule: "Indemnités forfaitaires de bénévoles exonérées jusqu'à un plafond journalier et annuel.",
    calculation: { formula: "≤ plafonds", params: { perDay: 41.48, perYear: 1659.29, firefightersNet: 7310 } },
    confidence: "HIGH", sourceInternal: [src("IPP_VI", "Indemnités pour bénévoles"), src("SOL_2204", "Résumé")], tests: T,
  }),
  defineRule({
    id: "IPP_TAUX_DISTINCTS_SPORT_HORECA", domain: "IPP", category: "professionnel", taxYear: Y,
    rule: "Sportifs : première tranche taxée distinctement (16,5 % avant 26 ans, 33 % ensuite) ; extras horeca : 33 % sauf barème plus favorable.",
    calculation: { formula: "tranche × taux distinct", params: { sportCap: 23970, youngRate: 0.165, adultRate: 0.33, horecaRate: 0.33 } },
    confidence: "MEDIUM", sourceInternal: [src("IPP_VI", "Sportifs ; Horeca")], tests: T,
  }),
  defineRule({
    id: "IPP_HEURES_SUPPLEMENTAIRES", domain: "IPP", category: "professionnel", taxYear: null,
    rule: "Heures supplémentaires avec sursalaire : réduction d'impôt de 66,81 % (sursalaire 20 %) ou 57,75 % (50/100 %) sur la rémunération de base, jusqu'à 130 heures.",
    taxpayerTypes: ["salarie"],
    calculation: { formula: "base × taux", params: { rate20: 0.6681, rate50: 0.5775, maxHours: 130, maxHoursConstruction: 180, maxHoursHoreca: 360 } },
    confidence: "MEDIUM", sourceInternal: [src("IPP_VI", "Heures supplémentaires")], tests: T,
  }),

  // ----------------------------------------------------------- réductions d'impôt
  defineRule({
    id: "IPP_REDUCTION_LIBERALITES", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Dons à des institutions agréées : réduction de 45 % à partir de 40 € par institution.",
    calculation: { formula: "dons × 45 %", params: { rate: 0.45, minimum: 40 } },
    confidence: "MEDIUM", sourceInternal: [src("SOL_2204", "Tableau des réductions")], tests: T,
  }),
  defineRule({
    id: "IPP_REDUCTION_GARDE_ENFANTS", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Frais de garde : réduction de 45 % des frais, plafonnés par jour de garde, pour un enfant à charge gardé par une institution reconnue.",
    calculation: { formula: "somme(min(frais/jour, plafond)) × 45 %", params: { rate: 0.45, dailyCap: 16.4, maxAge: 14, maxAgeDisabled: 21 } },
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("SOL_2204", "Tableau des réductions (14 / 21 ans)"), src("IPP_II", "Co-parenté (12 / 18 ans)")], tests: T,
    conflicts: ["CONFLICT_GARDE_ENFANTS_AGE"],
  }),
  defineRule({
    id: "IPP_REDUCTION_EPARGNE_PENSION", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Épargne-pension : 30 % jusqu'au plafond classique, ou 25 % jusqu'au plafond majoré.",
    calculation: { formula: "versement plafonné × taux", params: { classicRate: 0.3, classicCap: 1020, raisedRate: 0.25, raisedCap: 1310 } },
    conditions: ["18 à 65 ans", "engagement d'au moins 10 ans", "établissement de l'EEE"],
    confidence: "MEDIUM", sourceInternal: [src("SOL_2204", "Tableau des réductions")], tests: T,
  }),
  defineRule({
    id: "IPP_REDUCTION_TITRES_SERVICES", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Titres-services et chèques ALE : avantage régional (taux et plafond selon la région).",
    calculation: { formula: "montant plafonné × taux régional", params: { cap: 1790, rates: { flandre: 0.2, bruxelles: 0.15, wallonie: 0.3 } } },
    confidence: "LOW", requiresVerification: true, sourceInternal: [src("SOL_2204", "Tableau des réductions")], tests: T,
  }),
  defineRule({
    id: "IPP_REDUCTION_STARTERS_CROISSANCE", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Actions de sociétés débutantes (45 % micro, 30 % PME) ou en croissance (25 %) ; reprise au prorata en cas de revente dans les 4 ans.",
    calculation: { formula: "investissement × taux ; reprise = avantage × mois restants / 48", params: { micro: 0.45, pme: 0.3, growth: 0.25, holdingMonths: 48 } },
    confidence: "MEDIUM", sourceInternal: [src("SOL_2204", "Tableau des réductions ; Ex. 6")], tests: T,
  }),
  defineRule({
    id: "IPP_REDUCTION_VEHICULE_ELECTRIQUE", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Véhicule électrique neuf : 15 % du prix TVA comprise, plafonné selon le type.",
    calculation: { formula: "min(prix × 15 %, plafond)", params: { rate: 0.15, capCar: 5530, capOther: 3270 } },
    confidence: "MEDIUM", sourceInternal: [src("SOL_2204", "Tableau des réductions ; Ex. 6")], tests: T,
  }),
  defineRule({
    id: "IPP_REDUCTION_ADOPTION", domain: "IPP", category: "reductions", taxYear: Y,
    rule: "Frais d'adoption : réduction de 20 %, plafonnée.",
    calculation: { formula: "min(frais × 20 %, plafond)", params: { rate: 0.2, cap: 6530 } },
    confidence: "MEDIUM", sourceInternal: [src("SOL_2204", "Tableau des réductions")], tests: T,
  }),
];
