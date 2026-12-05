import { useEffect, useRef, useState } from 'react'
import './App.css'

const NAV = [
  { id: 'accueil', label: 'Accueil', href: '#accueil' },
  { id: 'a-propos', label: 'À propos', href: '#positionnement' },
  { id: 'activites', label: 'Mes activités', href: '#domaines' },
  { id: 'projets', label: 'Mes projets', href: '#projets' },
  { id: 'consulting', label: 'Consulting & Services', href: '#tarifs' },
  { id: 'actualites', label: 'Actualités', href: '#actualites' },
  { id: 'contact', label: 'Contact', href: '#invitation' },
]

const PRICING_TIERS = [
  {
    id: 'diagnostic',
    num: '01',
    name: 'Diagnostic',
    cadence: 'Mission courte',
    price: 'Sur devis',
    note: 'Montant [À FOURNIR] — confirmation Jordy',
    deliverables: [
      'Cadrage de la situation (finance, projet ou activité)',
      'Analyse ciblée et priorisation des enjeux',
      'Recommandations écrites et prochaines étapes',
    ],
  },
  {
    id: 'accompagnement',
    num: '02',
    name: 'Accompagnement',
    cadence: 'Engagement défini',
    price: 'Sur devis',
    note: 'Fourchette indicative [À FOURNIR]',
    featured: true,
    deliverables: [
      'Pilotage opérationnel et points de suivi réguliers',
      'Structuration budgets, trésorerie ou plan d’action',
      'Coordination des parties prenantes et livrables',
    ],
  },
  {
    id: 'partenariat',
    num: '03',
    name: 'Partenariat',
    cadence: 'Relation continue',
    price: 'Sur devis',
    note: 'Retainer / forfait [À FOURNIR]',
    deliverables: [
      'Disponibilité récurrente et priorisation partagée',
      'Accompagnement entrepreneurial & développement commercial',
      'Suivi stratégique sur la durée (revue périodique)',
    ],
  },
]

const DOMAINS = [
  {
    num: '01',
    title: 'Entrepreneuriat & développement commercial',
    text: 'Structuration d’activités, go-to-market et développement commercial.',
  },
  {
    num: '02',
    title: 'Gestion financière',
    text: 'Organisation, budgets, trésorerie et analyse charges / produits pour indépendants et entreprises.',
  },
  {
    num: '03',
    title: 'Fintech & SaaS',
    text: 'Conception et pilotage de produits numériques autour de la fiscalité, de la comptabilité et des flux financiers.',
  },
  {
    num: '04',
    title: 'Culture, médias & innovation digitale',
    text: 'Plateformes et initiatives qui mettent en valeur les cultures congolaise et africaine.',
  },
  {
    num: '05',
    title: 'Management & gestion de projet',
    text: 'Coordination, cadrage et accompagnement entrepreneurial de bout en bout.',
  },
]

const PROJECTS = [
  {
    id: '243kulture',
    name: '243Kulture',
    status: 'En développement',
    summary:
      'Plateforme digitale dédiée à la culture congolaise et africaine — vision communautaire, fonctionnalités produit et ambitions internationales.',
  },
  {
    id: 'finance',
    name: 'Gestion financière & consulting',
    status: 'Actif',
    summary:
      'Conseil financier : organisation, budgets, cash-flow, business plans et soutien administratif / financier.',
  },
  {
    id: 'jovatax',
    name: 'Jovatax',
    status: 'SaaS — certaines fonctions en développement',
    summary:
      'SaaS belge pour indépendants : moteurs fiscaux, documentation, facturation et assistance comptable. Les fonctionnalités encore en cours ne sont pas présentées comme disponibles.',
  },
  {
    id: 'consulting',
    name: 'Consulting & développement de projets',
    status: 'Actif',
    summary:
      'Gestion de projet, coordination, développement commercial et accompagnement entrepreneurial.',
  },
]

function useReveal() {
  const ref = useRef(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return undefined

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      node.classList.add('is-visible')
      return undefined
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          node.classList.add('is-visible')
          observer.disconnect()
        }
      },
      { threshold: 0.18, rootMargin: '0px 0px -8% 0px' },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return ref
}

function Reveal({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useReveal()
  return (
    <Tag ref={ref} className={`reveal ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  )
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [heroReady, setHeroReady] = useState(false)
  const [parallax, setParallax] = useState(0)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => setHeroReady(true))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > window.innerHeight * 0.72)
      if (!reduce) {
        setParallax(Math.min(y * 0.18, 120))
      }
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="site">
      <a className="skip-link" href="#accueil">
        Aller au contenu
      </a>

      <header
        className={`site-header ${heroReady ? 'is-ready' : ''} ${scrolled ? 'is-scrolled' : ''}`}
      >
        <div className="container header-inner">
          <a className="wordmark" href="#accueil" onClick={closeMenu}>
            Jordy Lassman
          </a>

          <nav className="nav-desktop" aria-label="Navigation principale">
            {NAV.map((item) => (
              <a key={item.id} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>

          <div className="header-actions">
            <div className="lang-switch" aria-label="Langue">
              <span className="lang-active" aria-current="true">
                FR
              </span>
              <span className="lang-muted" title="Traduction à venir">
                EN
              </span>
              <span className="lang-muted" title="Vertaling volgt">
                NL
              </span>
            </div>
            <button
              type="button"
              className={`menu-toggle ${menuOpen ? 'is-open' : ''}`}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span className="sr-only">{menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}</span>
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div
        id="mobile-nav"
        className={`mobile-nav ${menuOpen ? 'is-open' : ''}`}
        hidden={!menuOpen}
      >
        <nav aria-label="Navigation mobile">
          {NAV.map((item, i) => (
            <a
              key={item.id}
              href={item.href}
              style={{ transitionDelay: menuOpen ? `${80 + i * 40}ms` : '0ms' }}
              onClick={closeMenu}
            >
              <span className="mobile-nav-index">{String(i + 1).padStart(2, '0')}</span>
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      <main>
        <section id="accueil" className={`hero ${heroReady ? 'is-ready' : ''}`}>
          <div
            className="hero-visual"
            style={{ transform: `translate3d(0, ${parallax * 0.35}px, 0) scale(1.04)` }}
            aria-hidden="true"
          >
            <div className="hero-gradient" />
            <div className="hero-grain" />
            <div className="hero-geometry">
              <span className="geo geo-a" />
              <span className="geo geo-b" />
              <span className="geo geo-c" />
            </div>
          </div>

          <div className="container hero-content">
            <p className="hero-brand">Jordy Lassman</p>
            <h1 className="hero-title">
              Entrepreneur · Consultant ·
              <br />
              Développeur de projets
            </h1>
            <p className="hero-lede">
              Accompagner la structuration, le financement et l’innovation — de l’idée à
              l’exécution.
            </p>
            <div className="hero-cta">
              <a className="btn btn-primary" href="#invitation">
                Discuter d’un projet
              </a>
              <a className="btn btn-ghost" href="#projets">
                Voir les projets
              </a>
            </div>
          </div>

          <div className="hero-scroll" aria-hidden="true">
            <span>Défiler</span>
            <i />
          </div>
        </section>

        <section id="positionnement" className="section section-position">
          <div className="container">
            <Reveal className="section-kicker">
              <span className="kicker-line" />
              <span>Positionnement</span>
            </Reveal>
            <div className="position-grid">
              <Reveal as="h2" className="section-title">
                Ce que je construis
              </Reveal>
              <Reveal className="position-copy">
                <p>
                  Je travaille à la croisée de l’entrepreneuriat, de la gestion financière et
                  des produits numériques — avec une attention particulière à la culture et à
                  l’innovation digitale.
                </p>
                <p className="content-gap">
                  <strong>Bio détaillée — [À FOURNIR]</strong>
                  <br />
                  Parcours, formations et éléments biographiques seront rédigés par Jordy.
                  Aucun détail personnel n’est inventé dans cette maquette.
                </p>
                <a className="text-link" href="#positionnement">
                  En savoir plus — À propos
                </a>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="domaines" className="section section-domains">
          <div className="container">
            <Reveal className="section-kicker">
              <span className="kicker-line" />
              <span>Domaines</span>
            </Reveal>
            <Reveal as="h2" className="section-title">
              Cinq axes d’intervention
            </Reveal>
            <ul className="domain-list">
              {DOMAINS.map((domain, index) => (
                <Reveal as="li" key={domain.num} className="domain-row">
                  <span className="domain-num">{domain.num}</span>
                  <div className="domain-body">
                    <h3>{domain.title}</h3>
                    <p>{domain.text}</p>
                  </div>
                  <span className="domain-index" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </Reveal>
              ))}
            </ul>
            <Reveal>
              <a className="text-link" href="#domaines">
                Voir Mes activités
              </a>
            </Reveal>
          </div>
        </section>

        <section id="projets" className="section section-projects">
          <div className="container">
            <Reveal className="section-kicker kicker-on-dark">
              <span className="kicker-line" />
              <span>Projets</span>
            </Reveal>
            <Reveal as="h2" className="section-title title-on-dark">
              Projets sélectionnés
            </Reveal>
            <div className="project-stack">
              {PROJECTS.map((project) => (
                <Reveal as="article" key={project.id} className="project-band">
                  <div className="project-meta">
                    <h3>{project.name}</h3>
                    <p className="project-status">{project.status}</p>
                  </div>
                  <p className="project-summary">{project.summary}</p>
                  <a className="text-link link-on-dark" href={`#projets-${project.id}`}>
                    Page projet — maquette
                  </a>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section id="tarifs" className="section section-pricing">
          <div className="container">
            <Reveal className="section-kicker">
              <span className="kicker-line" />
              <span>Consulting &amp; Services</span>
            </Reveal>
            <div className="pricing-intro">
              <Reveal as="h2" className="section-title">
                Grille tarifaire
              </Reveal>
              <Reveal>
                <p className="pricing-lede">
                  Trois formats d’intervention — du cadrage ponctuel au partenariat dans la
                  durée. Les montants restent à confirmer&nbsp;; aucun prix inventé ici.
                </p>
              </Reveal>
            </div>

            <div className="pricing-grid" role="list">
              {PRICING_TIERS.map((tier) => (
                <Reveal
                  as="article"
                  key={tier.id}
                  className={`pricing-tier ${tier.featured ? 'is-featured' : ''}`}
                  role="listitem"
                >
                  <header className="pricing-tier-head">
                    <span className="pricing-num">{tier.num}</span>
                    <p className="pricing-cadence">{tier.cadence}</p>
                    <h3>{tier.name}</h3>
                    <p className="pricing-amount">{tier.price}</p>
                    <p className="pricing-note">{tier.note}</p>
                  </header>
                  <ul className="pricing-deliverables">
                    {tier.deliverables.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <a className="text-link" href="#invitation">
                    Demander un devis
                  </a>
                </Reveal>
              ))}
            </div>

            <Reveal className="pricing-footnote">
              <p>
                La grille complète et les montants définitifs vivront sur{' '}
                <strong>Consulting &amp; Services</strong>. Cette section Accueil en est le
                teaser éditorial.
              </p>
              <p className="content-gap">
                Tarifs EUR réels — [À FOURNIR par Jordy]. Positionnement premium&nbsp;: devis
                sur mesure plutôt que grille figée publique, sauf validation contraire.
              </p>
            </Reveal>
          </div>
        </section>

        <section id="actualites" className="section section-news">
          <div className="container">
            <Reveal className="section-kicker">
              <span className="kicker-line" />
              <span>Actualités</span>
            </Reveal>
            <Reveal as="h2" className="section-title">
              Publications
            </Reveal>
            <Reveal className="news-empty">
              <p>
                Aucune publication listée pour l’instant — la section sera alimentée avec du
                contenu réel.
              </p>
              <p className="content-gap">[ACTUALITÉS À FOURNIR]</p>
            </Reveal>
          </div>
        </section>

        <section id="invitation" className="section section-invite">
          <div className="container invite-panel">
            <Reveal className="section-kicker">
              <span className="kicker-line" />
              <span>Contact</span>
            </Reveal>
            <Reveal as="h2" className="section-title">
              Travaillons ensemble
            </Reveal>
            <Reveal>
              <p className="invite-lede">
                Pour un projet, un conseil financier ou un accompagnement entrepreneurial —
                écrivez-moi.
              </p>
            </Reveal>
            <Reveal className="invite-actions">
              <a className="btn btn-primary" href="mailto:[EMAIL%20À%20FOURNIR]">
                Écrire — [EMAIL À FOURNIR]
              </a>
              <a className="btn btn-secondary" href="#invitation">
                Télécharger le profil PDF — [PLACEHOLDER]
              </a>
            </Reveal>
            <Reveal className="invite-meta">
              <p>
                LinkedIn :{' '}
                <span className="content-gap-inline">[URL LINKEDIN À FOURNIR]</span>
              </p>
              <p>
                Téléphone :{' '}
                <span className="content-gap-inline">[TÉLÉPHONE À FOURNIR]</span>
              </p>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <p className="footer-brand">Jordy Lassman</p>
            <p className="footer-tag">Entrepreneur · Consultant · Développeur de projets</p>
          </div>
          <nav aria-label="Pied de page">
            {NAV.map((item) => (
              <a key={item.id} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="footer-aside">
            <p>Langue : FR · EN · NL</p>
            <p className="footer-note">
              Maquette pré-développement — contenu réel à valider. Aucun client, métrique ou
              témoignage inventé.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
