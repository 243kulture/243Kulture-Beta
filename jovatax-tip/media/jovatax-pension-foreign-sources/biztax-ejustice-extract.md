# Notes d’extraction — Biztax (filing) + ejustice (Journal officiel)

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24  
**Règle :** **aucun faux dépôt** · honesty `BLOCKED` / `ACCOUNTANT_REQUIRED`

---

## Biztax — e-service déclaration sociétés / IPM / INR-soc

**URL :** https://finances.belgium.be/fr/E-services/biztax  
**Id :** `SPF_BIZTAX`

### Rôle officiel (SPF)

- Introduire déclarations : **impôt des sociétés (ISoc)**, **impôt des personnes morales (IPM)**, **impôt des non-résidents / sociétés (INR-soc)**.
- ASBL / fondation → lien infos déclaration IPM (pas IPP).
- Accès aussi via **MyMinfin** onglet « Ma déclaration » (depuis 02.12.2025) — fonctionnalités inchangées.
- Certificats Isabel / Globalsign : **plus** d’accès e-services SPF depuis **31.01.2024**.

### Actualités / délais (faits page, EI 2026)

- Ouverture Biztax EI **2026** (annoncée 30.04.2026).
- Date limite dépôts bilans **31.12.2025 → 28.02.2026** : **30.09.2026**.
- Report : déclarations ISoc / INR-soc / IPM avec délai initial **30.09–14.10.2026** → report au **15.10.2026** inclus.
- Priorité remboursement si dépôt ≤ **28.08.2026** (sauf exception, remboursement fin déc. 2026) ; paiements traités à partir du **01.10.2026**.
- Annexe **275 A** réserve de liquidation — précisions EI 2026 (doc SPF, non inventoriée ici).
- Notifications e-Box entreprises (phase 1 / prochaine) pour certains documents contrôle / taxation ; rapport de contrôle via MyMinfin.

### Mapping moteur Jovatax (honnête)

| Intent | Statut tip |
|--------|------------|
| Estimer ISOC PME (syllabus tip existant) | `ESTIMATE` (hors Biztax) |
| IPM ASBL | déjà stub → `ACCOUNTANT_REQUIRED` |
| **Déposer** via Biztax depuis Jovatax | **`BLOCKED`** jusqu’à intégration réelle |
| Afficher « déclaration déposée / validée filing » | **interdit** sans preuve e-service |
| Pointer utilisateur vers Biztax / MyMinfin | OK guidance engine-only |

**Pas** de montants d’impôt inventés depuis cette page.

---

## ejustice — Moniteur belge / Justel / personnes morales

**URL :** https://www.ejustice.just.fgov.be/cgi/welcome.pl  
**Id :** `EJUSTICE_MB`

### Contenu fetch

Page d’accueil bilingue (NL dominant dans le fetch) : le **Moniteur belge** produit/diffuse publications officielles (papier + électronique).

Recherches possibles :

1. Site officiel du Moniteur belge  
2. Banque de données des **personnes morales**  
3. Banque **Justel** — législation consolidée  

Coordonnées citées : Antwerpsesteenweg 53, 1000 Brussel · T 0800-98 809.

### Mapping moteur (honnête)

| Intent | Statut tip |
|--------|------------|
| Lookup loi / MB / Justel (lien source) | OK engine-only référence |
| Auto-résoudre article CIR / MB et calculer | `ACCOUNTANT_REQUIRED` / `MISSING` si texte non ingéré |
| Filing / publication acte / dépôt société | **pas** le rôle de cette URL — **ne pas** simuler un dépôt |
| BCE / statut personne morale live | hors scope sauf autre intégration — `BLOCKED` / `MISSING` |

---

## Sanitizer

Exclure chemins + ids `SPF_BIZTAX`, `EJUSTICE_MB` du dump client ; ne jamais présenter Biztax comme « fait dans l’app ».
