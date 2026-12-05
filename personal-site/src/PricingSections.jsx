import { TIERS, UI } from './pricingData'

function Passthrough({ as: Tag = 'div', className = '', children, ...rest }) {
  return (
    <Tag className={className} {...rest}>
      {children}
    </Tag>
  )
}

function TierColumns({ tiers, ui, Reveal: R, compact = false }) {
  return (
    <div className={`pricing-grid ${compact ? 'is-compact' : ''}`} role="list">
      {tiers.map((tier) => (
        <R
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
          </header>

          {!compact ? <p className="pricing-intro-text">{tier.intro}</p> : null}

          <ul className="pricing-deliverables">
            {(compact ? tier.bullets.slice(0, 3) : tier.bullets).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          {!compact && tier.noteKey ? (
            <p className="pricing-note">{ui[tier.noteKey]}</p>
          ) : null}

          {!compact && tier.option ? (
            <div className="pricing-option">
              <p className="pricing-option-title">
                {ui[tier.option.titleKey]} —{' '}
                <strong>{ui[tier.option.priceKey]}</strong>
              </p>
              <ul className="pricing-option-list">
                {tier.option.includes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="pricing-note">{ui[tier.option.aloneKey]}</p>
            </div>
          ) : null}

          {!compact ? (
            <a className="text-link" href={tier.href}>
              {tier.cta}
            </a>
          ) : null}
        </R>
      ))}
    </div>
  )
}

export function PricingTeaser({ locale = 'fr', Reveal: R = Passthrough }) {
  const ui = UI[locale]
  const tiers = TIERS[locale]

  return (
    <section id="tarifs" className="section section-pricing-teaser">
      <div className="container">
        <R className="section-kicker">
          <span className="kicker-line" />
          <span>{ui.tarifsKicker}</span>
        </R>
        <div className="pricing-intro">
          <R as="h2" className="section-title">
            {ui.teaserTitle}
          </R>
          <R>
            <p className="pricing-lede">{ui.teaserLede}</p>
            <p className="htva-banner">{ui.htvaNote}</p>
          </R>
        </div>

        <TierColumns tiers={tiers} ui={ui} Reveal={R} compact />

        <R className="pricing-footnote">
          <a className="btn btn-primary" href="#consulting-services">
            {ui.seeFull}
          </a>
        </R>
      </div>
    </section>
  )
}

export function ConsultingServicesFull({ locale = 'fr', Reveal: R = Passthrough }) {
  const ui = UI[locale]
  const tiers = TIERS[locale]

  return (
    <section id="consulting-services" className="section section-pricing-full">
      <div className="container">
        <R className="section-kicker">
          <span className="kicker-line" />
          <span>{ui.consultingKicker}</span>
        </R>
        <R as="h2" className="section-title">
          {ui.fullTitle}
        </R>
        <R>
          <p className="pricing-lede full-lede">{ui.fullLede}</p>
          <p className="htva-banner">{ui.htvaNote}</p>
        </R>

        <TierColumns tiers={tiers} ui={ui} Reveal={R} />

        <R as="article" className="consultation-band">
          <div className="consultation-copy">
            <h3>{ui.consultationTitle}</h3>
            <p className="pricing-amount">{ui.consultationPrice}</p>
            <p>{ui.consultationLede}</p>
          </div>
          <a className="btn btn-secondary" href="#invitation">
            {ui.consultationCta}
          </a>
        </R>

        <div className="policy-row">
          <R as="div" className="policy-block">
            <h3 className="policy-title">{ui.conditionsTitle}</h3>
            <ul className="policy-list">
              {ui.conditions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </R>
          <R as="div" className="policy-block">
            <h3 className="policy-title">{ui.limitsTitle}</h3>
            <p className="activity-intro">{ui.limitsIntro}</p>
            <ul className="policy-list">
              {ui.limits.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="section-note">{ui.limitsClosing}</p>
          </R>
        </div>

        <R className="pricing-closing">
          <a className="btn btn-primary" href="#invitation">
            {ui.askQuote}
          </a>
        </R>
      </div>
    </section>
  )
}
