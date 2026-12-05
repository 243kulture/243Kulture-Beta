/** Consulting & Services — Business & Project Consulting only (2026–2027). HTVA. */

export const LOCALES = ['fr', 'en', 'nl']

export const UI = {
  fr: {
    langLabel: 'Langue',
    tarifsKicker: 'Tarifs',
    consultingKicker: 'Consulting & Services',
    teaserTitle: 'Accompagnement professionnel',
    teaserLede:
      'Diagnostic, accompagnement opérationnel ou partenariat dans la durée — pour structurer votre activité et clarifier vos priorités.',
    seeFull: 'Voir Consulting & Services',
    fullTitle: 'Consulting & Services',
    fullLede:
      'Accompagnement des indépendants, entrepreneurs, petites entreprises, ASBL et PME : organisation, suivi budgétaire et développement de projet.',
    htvaNote:
      'Tous les tarifs sont exprimés en euros hors TVA (HTVA). La TVA est ajoutée au taux légal applicable. Chaque mission fait l’objet d’un devis précisant livrables et modalités.',
    consultationTitle: 'Consultation professionnelle',
    consultationPrice: '70 € HTVA / heure',
    consultationLede:
      'Un échange ponctuel pour analyser une situation, obtenir un regard extérieur et identifier des pistes d’action concrètes.',
    consultationCta: 'Réserver une consultation',
    conditionsTitle: 'Mentions',
    conditions: [
      'Tarifs HTVA ; TVA au taux légal applicable.',
      'Chaque mission fait l’objet d’un devis avec livrables et modalités.',
    ],
    limitsTitle: 'Cadre professionnel',
    limitsIntro:
      'Ces prestations portent sur le project management entrepreneurial, l’organisation administrative, le suivi budgétaire et la préparation documentaire.',
    limits: [
      'Pas de tenue de comptabilité pour tiers',
      'Pas de certification comptable',
      'Pas de conseil fiscal réglementé',
    ],
    limitsClosing:
      'Les missions réglementées relèvent d’un professionnel habilité (ITAA).',
    askQuote: 'Demander un devis',
    baseNote: 'Base indicative de trois heures.',
    optionBp: 'Option — Accompagnement avec business plan',
    optionBpPrice: '1 250 € HTVA',
    bpAlone: 'Business plan seul : 850 € HTVA',
  },
  en: {
    langLabel: 'Language',
    tarifsKicker: 'Fees',
    consultingKicker: 'Consulting & Services',
    teaserTitle: 'Professional support',
    teaserLede:
      'Diagnostic, operational support or an ongoing partnership — to structure your activity and clarify priorities.',
    seeFull: 'View Consulting & Services',
    fullTitle: 'Consulting & Services',
    fullLede:
      'Support for freelancers, entrepreneurs, small businesses, non-profits and SMEs: organisation, budget follow-up and project development.',
    htvaNote:
      'All fees are stated in euros excluding VAT (HTVA). VAT is added at the applicable legal rate. Each engagement is confirmed with a quote detailing deliverables and terms.',
    consultationTitle: 'Professional consultation',
    consultationPrice: '€70 excl. VAT / hour',
    consultationLede:
      'A focused conversation to analyse a situation, gain an outside perspective and identify concrete next steps.',
    consultationCta: 'Book a consultation',
    conditionsTitle: 'Notes',
    conditions: [
      'Fees excl. VAT; VAT at the applicable legal rate.',
      'Each engagement is confirmed with a quote including deliverables and terms.',
    ],
    limitsTitle: 'Professional scope',
    limitsIntro:
      'These services cover entrepreneurial project management, administrative organisation, budget follow-up and document preparation.',
    limits: [
      'No bookkeeping for third parties',
      'No accounting certification',
      'No regulated tax advice',
    ],
    limitsClosing:
      'Regulated work belongs with a licensed professional (ITAA).',
    askQuote: 'Request a quote',
    baseNote: 'Indicative basis of three hours.',
    optionBp: 'Option — Support with business plan',
    optionBpPrice: '€1,250 excl. VAT',
    bpAlone: 'Business plan only: €850 excl. VAT',
  },
  nl: {
    langLabel: 'Taal',
    tarifsKicker: 'Tarieven',
    consultingKicker: 'Consulting & Services',
    teaserTitle: 'Professionele begeleiding',
    teaserLede:
      'Diagnose, operationele begeleiding of een doorlopend partnerschap — om uw activiteit te structureren en prioriteiten te verhelderen.',
    seeFull: 'Bekijk Consulting & Services',
    fullTitle: 'Consulting & Services',
    fullLede:
      'Begeleiding van zelfstandigen, ondernemers, kleine bedrijven, vzw’s en kmo’s: organisatie, budgetopvolging en projectontwikkeling.',
    htvaNote:
      'Alle tarieven zijn in euro exclusief btw (HTVA). De btw wordt toegevoegd tegen het wettelijke tarief. Elke opdracht krijgt een offerte met deliverables en modaliteiten.',
    consultationTitle: 'Professionele consultatie',
    consultationPrice: '70 € excl. btw / uur',
    consultationLede:
      'Een gerichte uitwisseling om een situatie te analyseren, een externe blik te krijgen en concrete actiepunten te identificeren.',
    consultationCta: 'Consultatie aanvragen',
    conditionsTitle: 'Vermeldingen',
    conditions: [
      'Tarieven excl. btw; btw tegen het wettelijke tarief.',
      'Elke opdracht krijgt een offerte met deliverables en modaliteiten.',
    ],
    limitsTitle: 'Professioneel kader',
    limitsIntro:
      'Deze diensten betreffen entrepreneurieel projectmanagement, administratieve organisatie, budgetopvolging en documentvoorbereiding.',
    limits: [
      'Geen boekhouding voor derden',
      'Geen boekhoudkundige certificering',
      'Geen gereglementeerd fiscaal advies',
    ],
    limitsClosing:
      'Gereglementeerde opdrachten horen bij een bevoegd professional (ITAA).',
    askQuote: 'Offerte aanvragen',
    baseNote: 'Indicatieve basis van drie uur.',
    optionBp: 'Optie — Begeleiding met businessplan',
    optionBpPrice: '1 250 € excl. btw',
    bpAlone: 'Enkel businessplan: 850 € excl. btw',
  },
}

export const TIERS = {
  fr: [
    {
      id: 'diagnostic',
      num: '01',
      name: 'Diagnostic',
      cadence: 'Mission courte',
      price: '210 € HTVA',
      intro:
        'Une première analyse pour comprendre votre situation, identifier les priorités et définir les prochaines étapes.',
      bullets: [
        'Cadrage administratif, financier et organisationnel',
        'Analyse des difficultés et des enjeux',
        'Identification des priorités',
        'Recommandations écrites et plan d’action',
        'Rendez-vous de restitution',
      ],
      noteKey: 'baseNote',
      cta: 'Demander un diagnostic',
      href: '#invitation',
    },
    {
      id: 'accompagnement',
      num: '02',
      name: 'Accompagnement',
      cadence: 'Engagement défini',
      price: 'À partir de 650 € HTVA',
      featured: true,
      intro:
        'Un accompagnement opérationnel pour structurer votre activité, améliorer votre organisation et mieux suivre vos ressources.',
      bullets: [
        'Organisation administrative',
        'Tableaux de suivi',
        'Suivi des factures et paiements',
        'Suivi budgétaire et prévisionnel',
        'Préparation de documents pour le comptable',
        'Accompagnement opérationnel',
      ],
      option: {
        titleKey: 'optionBp',
        priceKey: 'optionBpPrice',
        includes: [
          'Structuration',
          'Marché / clientèle',
          'Modèle économique',
          'Stratégie commerciale',
          'Plan opérationnel',
          'Prévisions indicatives',
          'Dossier final',
        ],
        aloneKey: 'bpAlone',
      },
      cta: 'Demander un accompagnement',
      href: '#invitation',
    },
    {
      id: 'partenariat',
      num: '03',
      name: 'Partenariat',
      cadence: 'Relation continue',
      price: 'À partir de 450 €/mois HTVA',
      intro:
        'Un accompagnement régulier pour suivre votre activité, structurer vos opérations et soutenir votre développement.',
      bullets: [
        'Disponibilité récurrente',
        'Priorisation partagée',
        'Suivi administratif et organisationnel',
        'Tableaux de bord et suivi budgétaire',
        'Accompagnement entrepreneurial',
        'Coordination',
        'Revues périodiques',
      ],
      cta: 'Discuter d’un partenariat',
      href: '#invitation',
    },
  ],
  en: [
    {
      id: 'diagnostic',
      num: '01',
      name: 'Diagnostic',
      cadence: 'Short engagement',
      price: '€210 excl. VAT',
      intro:
        'An initial analysis to understand your situation, identify priorities and define next steps.',
      bullets: [
        'Administrative, financial and organisational framing',
        'Analysis of difficulties and stakes',
        'Priority setting',
        'Written recommendations and action plan',
        'Debrief meeting',
      ],
      noteKey: 'baseNote',
      cta: 'Request a diagnostic',
      href: '#invitation',
    },
    {
      id: 'accompagnement',
      num: '02',
      name: 'Support',
      cadence: 'Defined engagement',
      price: 'From €650 excl. VAT',
      featured: true,
      intro:
        'Operational support to structure your activity, improve organisation and track resources more effectively.',
      bullets: [
        'Administrative organisation',
        'Tracking spreadsheets',
        'Invoice and payment follow-up',
        'Budget and forecast follow-up',
        'Document preparation for your accountant',
        'Operational support',
      ],
      option: {
        titleKey: 'optionBp',
        priceKey: 'optionBpPrice',
        includes: [
          'Structuring',
          'Market / audience',
          'Business model',
          'Commercial strategy',
          'Operational plan',
          'Indicative forecasts',
          'Final dossier',
        ],
        aloneKey: 'bpAlone',
      },
      cta: 'Request support',
      href: '#invitation',
    },
    {
      id: 'partenariat',
      num: '03',
      name: 'Partnership',
      cadence: 'Ongoing relationship',
      price: 'From €450/month excl. VAT',
      intro:
        'Regular support to follow your activity, structure operations and sustain growth.',
      bullets: [
        'Recurring availability',
        'Shared prioritisation',
        'Administrative and organisational follow-up',
        'Dashboards and budget tracking',
        'Entrepreneurial support',
        'Coordination',
        'Periodic reviews',
      ],
      cta: 'Discuss a partnership',
      href: '#invitation',
    },
  ],
  nl: [
    {
      id: 'diagnostic',
      num: '01',
      name: 'Diagnose',
      cadence: 'Korte opdracht',
      price: '210 € excl. btw',
      intro:
        'Een eerste analyse om uw situatie te begrijpen, prioriteiten te identificeren en volgende stappen te bepalen.',
      bullets: [
        'Administratieve, financiële en organisationele kadering',
        'Analyse van moeilijkheden en uitdagingen',
        'Prioriteiten bepalen',
        'Schriftelijke aanbevelingen en actieplan',
        'Restitutiegesprek',
      ],
      noteKey: 'baseNote',
      cta: 'Diagnose aanvragen',
      href: '#invitation',
    },
    {
      id: 'accompagnement',
      num: '02',
      name: 'Begeleiding',
      cadence: 'Gedefinieerde opdracht',
      price: 'Vanaf 650 € excl. btw',
      featured: true,
      intro:
        'Operationele begeleiding om uw activiteit te structureren, organisatie te verbeteren en middelen beter op te volgen.',
      bullets: [
        'Administratieve organisatie',
        'Opvolgingstabellen',
        'Opvolging facturen en betalingen',
        'Budget- en prognose-opvolging',
        'Documentvoorbereiding voor de boekhouder',
        'Operationele begeleiding',
      ],
      option: {
        titleKey: 'optionBp',
        priceKey: 'optionBpPrice',
        includes: [
          'Structurering',
          'Markt / cliënteel',
          'Businessmodel',
          'Commerciële strategie',
          'Operationeel plan',
          'Indicatieve prognoses',
          'Einddossier',
        ],
        aloneKey: 'bpAlone',
      },
      cta: 'Begeleiding aanvragen',
      href: '#invitation',
    },
    {
      id: 'partenariat',
      num: '03',
      name: 'Partnerschap',
      cadence: 'Doorlopende relatie',
      price: 'Vanaf 450 €/maand excl. btw',
      intro:
        'Regelmatige begeleiding om uw activiteit op te volgen, operaties te structureren en groei te ondersteunen.',
      bullets: [
        'Terugkerende beschikbaarheid',
        'Gedeelde prioritering',
        'Administratieve en organisationele opvolging',
        'Dashboards en budgetopvolging',
        'Entrepreneuriale begeleiding',
        'Coördinatie',
        'Periodieke reviews',
      ],
      cta: 'Partnerschap bespreken',
      href: '#invitation',
    },
  ],
}
