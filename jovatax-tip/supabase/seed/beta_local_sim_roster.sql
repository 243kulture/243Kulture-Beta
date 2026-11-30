-- Simulation locale PRIVATE BETA — ADMIN + TESTER_01..10 sans PII réelle.
-- E-mails @jovatax.beta.invalid uniquement. Hashes = SHA-256 des codes locaux documentés
-- dans scripts/beta-local-sim.mjs (ne pas utiliser en production réelle).
-- Prérequis : migration 20261002000000_private_beta_v01 appliquée.
-- Les tokens en clair ne sont PAS stockés ici — seulement des hashes de codes locaux connus.

-- Codes locaux (hors prod) :
--   ADMIN      -> LOCAL-ADMIN-JOVATAX-BETA
--   TESTER_01  -> LOCAL-TESTER-01-JOVATAX
--   ...
--   TESTER_10  -> LOCAL-TESTER-10-JOVATAX
-- Générés via : node scripts/beta-local-sim.mjs --sql

-- Ce fichier est un marqueur ; préférer la sortie de beta-local-sim.mjs pour les INSERT.
select public.jovatax_beta_slot_counts() as slots_before_seed;
