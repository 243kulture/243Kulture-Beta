export const locales = ['fr', 'en', 'nl'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'fr';

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export const ui = {
  fr: {
    brand: 'Diasiwa Mayasi',
    tagline: 'Entrepreneur · Consultant · Développeur de projets',
    taglineLines: ['Entrepreneur · Consultant ·', 'Développeur de projets'],
    heroLede:
      'Structuration, financement et innovation — et sites ou apps pour que vos clients prennent rendez-vous facilement avec leur clientèle.',
    homeBuildTitle: 'Ce que je construis',
    homeBuildLede:
      'Au-delà du conseil, je construis des sites & apps de réservation personnalisés pour mes clients — Essentiel, Business ou Sur-mesure — pour que leur clientèle prenne rendez-vous facilement.',
    activitiesLede:
      'Cinq axes — dont sites & apps de réservation personnalisés, consulting et culture.',
    scrollHint: 'Défiler',
    ctaDiscuss: 'Discuter d’un projet',
    ctaProjects: 'Voir les projets',
    ctaServices: 'Consulting & Services',
    nav: {
      home: 'Accueil',
      about: 'À propos',
      activities: 'Mes activités',
      projects: 'Mes projets',
      consulting: 'Consulting & Services',
      news: 'Actualités',
      contact: 'Contact',
    },
    paths: {
      home: '',
      about: 'a-propos',
      activities: 'mes-activites',
      projects: 'mes-projets',
      consulting: 'consulting-services',
      news: 'actualites',
      contact: 'contact',
    },
    footerNote:
      'Site entrepreneurial — contenu réel uniquement. Aucun client, métrique ou témoignage inventé.',
    linkedin: 'LinkedIn',
    linkedinPlaceholder: 'URL LinkedIn à fournir',
    pdf: 'Profil PDF',
    pdfPlaceholder: 'PDF à fournir',
    emailPlaceholder: 'Email à fournir',
    phonePlaceholder: 'Téléphone à fournir',
    contentGap: 'Contenu à compléter',
    newsEmpty: 'Aucune publication pour l’instant.',
    readMore: 'Lire',
    backProjects: 'Tous les projets',
    status: {
      active: 'Actif',
      'in-development': 'En développement',
      advisory: 'Conseil',
    },
    contact: {
      title: 'Contact',
      lede: 'Pour un conseil, un projet, un site ou une app (prise de rendez-vous) — écrivez-moi.',
      name: 'Nom',
      email: 'Email',
      subject: 'Objet',
      subjects: {
        consulting: 'Consulting',
        project: 'Projet / produit digital',
        press: 'Presse',
        other: 'Autre',
      },
      message: 'Message',
      consent: 'J’accepte que mes données soient utilisées pour me recontacter.',
      submit: 'Envoyer',
      sending: 'Envoi…',
      success: 'Message envoyé. Merci.',
      error: 'Envoi impossible pour le moment. Réessayez plus tard.',
      configMissing:
        'Formulaire non configuré : définissez PUBLIC_FORMSPREE_ID (ou l’endpoint contact) dans l’environnement.',
    },
    seo: {
      siteName: 'Diasiwa Mayasi',
      defaultDescription:
        'Entrepreneur, consultant and project developer — structure, finance, and websites or apps that make client appointment booking easier.',
    },
  },
  en: {
    brand: 'Diasiwa Mayasi',
    tagline: 'Entrepreneur · Consultant · Project developer',
    taglineLines: ['Entrepreneur · Consultant ·', 'Project developer'],
    heroLede:
      'Structure, financing and innovation — plus websites or apps so your clients can book appointments with their customers easily.',
    homeBuildTitle: 'What I build',
    homeBuildLede:
      'Beyond advisory work, I build custom booking websites & apps for my clients — Essential, Business or Custom — so their customers can book appointments easily.',
    activitiesLede:
      'Five areas — including custom booking sites & apps, consulting and culture.',
    scrollHint: 'Scroll',
    ctaDiscuss: 'Discuss a project',
    ctaProjects: 'View projects',
    ctaServices: 'Consulting & Services',
    nav: {
      home: 'Home',
      about: 'About',
      activities: 'Activities',
      projects: 'Projects',
      consulting: 'Consulting & Services',
      news: 'News',
      contact: 'Contact',
    },
    paths: {
      home: '',
      about: 'a-propos',
      activities: 'mes-activites',
      projects: 'mes-projets',
      consulting: 'consulting-services',
      news: 'actualites',
      contact: 'contact',
    },
    footerNote:
      'Entrepreneurial site — real content only. No invented clients, metrics or testimonials.',
    linkedin: 'LinkedIn',
    linkedinPlaceholder: 'LinkedIn URL to provide',
    pdf: 'Profile PDF',
    pdfPlaceholder: 'PDF to provide',
    emailPlaceholder: 'Email to provide',
    phonePlaceholder: 'Phone to provide',
    contentGap: 'Content to complete',
    newsEmpty: 'No publications yet.',
    readMore: 'Read',
    backProjects: 'All projects',
    status: {
      active: 'Active',
      'in-development': 'In development',
      advisory: 'Advisory',
    },
    contact: {
      title: 'Contact',
      lede: 'For advice, a project, or a site/app (appointment booking) — get in touch.',
      name: 'Name',
      email: 'Email',
      subject: 'Subject',
      subjects: {
        consulting: 'Consulting',
        project: 'Project / digital product',
        press: 'Press',
        other: 'Other',
      },
      message: 'Message',
      consent: 'I agree that my data may be used to contact me back.',
      submit: 'Send',
      sending: 'Sending…',
      success: 'Message sent. Thank you.',
      error: 'Unable to send right now. Please try again later.',
      configMissing:
        'Form not configured: set PUBLIC_FORMSPREE_ID (or the contact endpoint) in the environment.',
    },
    seo: {
      siteName: 'Diasiwa Mayasi',
      defaultDescription:
        'Entrepreneur, consultant and project developer — structure, finance, and websites or apps that make client appointment booking easier.',
    },
  },
  nl: {
    brand: 'Diasiwa Mayasi',
    tagline: 'Entrepreneur · Consultant · Projectontwikkelaar',
    taglineLines: ['Entrepreneur · Consultant ·', 'Projectontwikkelaar'],
    heroLede:
      'Structurering, financiering en innovatie — plus sites of apps zodat uw cliënten vlot afspraken kunnen maken met hun klanten.',
    homeBuildTitle: 'Wat ik bouw',
    homeBuildLede:
      'Naast advies bouw ik gepersonaliseerde reservatie-sites & apps voor mijn cliënten — Essentieel, Business of Op maat — zodat hun klanten vlot een afspraak kunnen maken.',
    activitiesLede:
      'Vijf assen — waaronder gepersonaliseerde reservatie-sites & apps, consulting en cultuur.',
    scrollHint: 'Scrollen',
    ctaDiscuss: 'Een project bespreken',
    ctaProjects: 'Projecten bekijken',
    ctaServices: 'Consulting & Services',
    nav: {
      home: 'Home',
      about: 'Over',
      activities: 'Activiteiten',
      projects: 'Projecten',
      consulting: 'Consulting & Services',
      news: 'Nieuws',
      contact: 'Contact',
    },
    paths: {
      home: '',
      about: 'a-propos',
      activities: 'mes-activites',
      projects: 'mes-projets',
      consulting: 'consulting-services',
      news: 'actualites',
      contact: 'contact',
    },
    footerNote:
      'Entrepreneuriale site — enkel echte inhoud. Geen verzonnen klanten, metrics of getuigenissen.',
    linkedin: 'LinkedIn',
    linkedinPlaceholder: 'LinkedIn-URL te bezorgen',
    pdf: 'Profiel-PDF',
    pdfPlaceholder: 'PDF te bezorgen',
    emailPlaceholder: 'E-mail te bezorgen',
    phonePlaceholder: 'Telefoon te bezorgen',
    contentGap: 'Inhoud aan te vullen',
    newsEmpty: 'Nog geen publicaties.',
    readMore: 'Lees',
    backProjects: 'Alle projecten',
    status: {
      active: 'Actief',
      'in-development': 'In ontwikkeling',
      advisory: 'Advies',
    },
    contact: {
      title: 'Contact',
      lede: 'Voor advies, een project, of een site/app (afspraken) — schrijf me.',
      name: 'Naam',
      email: 'E-mail',
      subject: 'Onderwerp',
      subjects: {
        consulting: 'Consulting',
        project: 'Project / digitaal product',
        press: 'Pers',
        other: 'Andere',
      },
      message: 'Bericht',
      consent: 'Ik ga akkoord dat mijn gegevens gebruikt worden om me te antwoorden.',
      submit: 'Verzenden',
      sending: 'Verzenden…',
      success: 'Bericht verzonden. Dank u.',
      error: 'Verzenden lukte niet. Probeer later opnieuw.',
      configMissing:
        'Formulier niet geconfigureerd: stel PUBLIC_FORMSPREE_ID (of het contact-endpoint) in de omgeving in.',
    },
    seo: {
      siteName: 'Diasiwa Mayasi',
      defaultDescription:
        'Entrepreneur, consultant en projectontwikkelaar — structurering, finance, en websites of apps die afspraken met klanten eenvoudiger maken.',
    },
  },
} as const;

export function t(locale: Locale) {
  return ui[locale];
}

export function localizedPath(locale: Locale, pathKey: keyof (typeof ui)['fr']['paths']) {
  const path = ui[locale].paths[pathKey];
  return path ? `/${locale}/${path}/` : `/${locale}/`;
}

export function switchLocalePath(currentPath: string, nextLocale: Locale) {
  const parts = currentPath.split('/').filter(Boolean);
  if (parts.length === 0) return `/${nextLocale}/`;
  if (isLocale(parts[0])) {
    parts[0] = nextLocale;
    return `/${parts.join('/')}/`.replace(/\/+$/, '/') || `/${nextLocale}/`;
  }
  return `/${nextLocale}/`;
}
