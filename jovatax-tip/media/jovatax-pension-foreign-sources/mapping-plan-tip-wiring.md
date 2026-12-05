# Plan de câblage tip — corpus pension / foreign / RC / Biztax / ejustice / Airbnb align

**Statut :** **TIP WIRING BLOQUÉ** dans cet environnement (2026-11-24)  
**Cause :** checkout = `243Kulture-Beta` social only ; pas de worktree tip Jovatax ; branches fiscales `cursor/jovatax-*` absentes de `origin` ici ; agents cloud env = social only.  
**Base tip recommandée (quand dispo) :** stack sur **dernier tip fiscal** connu des bilans — ex. `cursor/jovatax-airbnb-spf-location-2d7f` (JV-59) ou `cursor/jovatax-ipp-isoc-reform-7bca` (JV-58), **pas** `main`.  
**Interdits :** push `main` · publish · password reset · invent barèmes hors corpus · dump corpus client.

---

## 1. Fichiers tip à toucher (quand tip monté)

| Zone | Fichiers (chemins tip historiques) | Action |
|------|-------------------------------------|--------|
| Sources KB | `src/engine/kb/sources.js` | Ajouter ids `MYPENSION_BE`, `SPF_PENSION_*`, `SPF_FOREIGN_*`, `SPF_LIVE_WORK_*`, `SPF_IMPATRIES`, `SPF_BIZTAX`, `EJUSTICE_MB`, `SPF_RC_*` ; `clientFacing: false` ; `exposure: "engine_only"` ; `SPF_AIRBNB_PLATFORM` → `lastVerified` seulement |
| Media tip | copier / linker `media/jovatax-pension-foreign-sources/` | Comme ISOC / Airbnb |
| Situations | `src/engine/multiProfile/situations.js` | `retraite` + `revenus_etrangers` : `A_VENIR` → **`PARTIAL`** (pas `REAL`) |
| KB rules | nouveaux `src/engine/kb/pensionGuidance.js`, `foreignIncomeGuidance.js`, `cadastralIncome.js` (noms indicatifs) | Guidance + gates ; **pas** faux calcul complet |
| IPP | `src/engine/engines/ippEngine.js` | Absorb optionnel `pensions` / `foreignIncome` / RC existant ; honesty |
| Sanitizer | `src/engine/chat/sanitizer.js` (ou équiv.) | Paths + prefixes `SPF_PENSION_`, `SPF_FOREIGN_`, `SPF_RC_`, `SPF_BIZTAX`, `EJUSTICE_`, `MYPENSION_` |
| Tests | `src/engine/tests/*` | Coverage PARTIAL ; MISSING sans data ; ACCOUNTANT convention ; Biztax BLOCKED ; RC sans montant → MISSING |

---

## 2. Cible coverage (documentée, non appliquée ici)

| Situation | Avant (audit) | Cible après wiring | Reste MANQUANT / gaps |
|-----------|---------------|--------------------|------------------------|
| `retraite` | `A_VENIR` / MANQUANT | **`PARTIAL`** | Barème réduction pension non publié pages SPF tip ; conventions pays hors app ; INR ; mypension live |
| `revenus_etrangers` | `A_VENIR` / MANQUANT | **`PARTIAL`** | Mapping convention exhaustif ; 276… ; dépôt PCC/TOB/Tax-on-web ; crypto évolutif |
| `immobilier` / propriétaire | déjà PARTIAL (Airbnb) | PARTIAL + RC gates renforcés | RC montant user ; facteurs correction étrangère ; précompte régional |
| Filing Biztax | absent / ISOC estimate | **`BLOCKED`** filing | Intégration e-service |
| ejustice | — | lookup ref only | Pas filing |

---

## 3. Honesty matrix (moteur)

| Input | Output |
|-------|--------|
| Profil retraite sans montants / fiche | `MISSING` |
| Pension BE avec codes 281.11 saisis | guidance Cadre V + `ESTIMATE` provision si IPP path partiel |
| Pension étrangère + pays app SPF | guidance A+C ; calcul convention → `ACCOUNTANT_REQUIRED` sauf mapping tip publié |
| Compte étranger déclaré sans PCC confirmé | guidance double obligation ; dépôt → `BLOCKED` |
| RC absent | `MISSING` (interdit inventer RC) |
| RC + coef année corpus | `ESTIMATE` imposable RC×coef×1,4 si path applicable |
| SPI / permis communal (Airbnb) | `MISSING` / `ACCOUNTANT_REQUIRED` |
| Biztax submit | `BLOCKED` |
| ejustice « déposer » | refuser — lookup only |

---

## 4. Ordre d’impl tip (suggestion)

1. Ingest media + `sources.js` + sanitizer (no behavior change).  
2. Bump `retraite` / `revenus_etrangers` → `PARTIAL` + banner gaps.  
3. Guidance modules searchable engine-only (checklist docs : fiche 281.11, mypension, Cadre V, PCC, cadre XIII).  
4. IPP absorb minimal **only** where params publiés corpus (RC coef ; codes fiche transcription ; **pas** réduction pension inventée).  
5. Tests honesty + sanitizer.  
6. Stack PR tip ; **pas** main.

---

## 5. Preuve tip absent (cette VM)

- `git branch -a` / `ls-remote` : uniquement branches **243Kulture-Beta** sociales.  
- `list-cloud-agents` (env) : agents social/community only.  
- Audit JV-71 : tip non monté.  
- Recovered fragments store : PCMN/AML/cabinet — **pas** `situations.js` live complet pour bump.
