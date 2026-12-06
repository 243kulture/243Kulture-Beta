# Diasiwa Mayasi — site personnel

Site entrepreneurial (Astro + React islands + MDX), isolé du produit 243Kulture.

## Stack

- Astro (SSG) + `@astrojs/react` + `@astrojs/mdx` + `@astrojs/sitemap`
- i18n : `/fr/`, `/en/`, `/nl/`
- Contenu : collections Markdown dans `src/content/`

## Développement

```bash
cd personal-site
npm install
cp .env.example .env   # optionnel
npm run dev
```

## Build

```bash
npm run build && npm run preview
```

## Contact

Le formulaire lit `PUBLIC_FORMSPREE_ID` ou `PUBLIC_CONTACT_FORM_ENDPOINT`. Sans variable, l’UI affiche un message de configuration — aucun secret n’est inventé.

## Contenu

- Consulting & Services = grille Business & Project Consulting (3 colonnes HTVA)
- Tarifs PM culturel 243Kulture = page projet `/mes-projets/243kulture/`
- Bio, LinkedIn, email, PDF : à fournir (placeholders honnêtes)
