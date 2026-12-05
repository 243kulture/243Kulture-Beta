#!/usr/bin/env node
/**
 * Simulation locale PRIVATE BETA V0.1 — ADMIN + TESTER_01..10 (pas de PII réelle).
 *
 * Usage:
 *   node scripts/beta-local-sim.mjs           # affiche roster JSON
 *   node scripts/beta-local-sim.mjs --sql     # INSERT SQL (hashes) pour SQL Editor
 *
 * Codes locaux connus uniquement pour sandbox — ne jamais les envoyer à de vrais testeurs.
 */
import { createHash } from "node:crypto";
import { buildLocalBetaRoster } from "../src/legal/betaSlots.js";

function localCode(id) {
  if (id === "ADMIN") return "LOCAL-ADMIN-JOVATAX-BETA";
  const m = /^TESTER_(\d{2})$/.exec(id);
  if (m) return `LOCAL-TESTER-${m[1]}-JOVATAX`;
  throw new Error(`id inconnu: ${id}`);
}

function hash(code) {
  return createHash("sha256").update(code.trim()).digest("hex");
}

const roster = buildLocalBetaRoster().map((row) => {
  const code = localCode(row.id);
  return { ...row, code, token_hash: hash(code) };
});

if (process.argv.includes("--sql")) {
  console.log("-- PRIVATE BETA local sim — hashes uniquement (codes hors git / doc locale)");
  console.log("-- Capacité : 1 admin + 10 testeurs. status = INVITED.");
  console.log("begin;");
  for (const r of roster) {
    console.log(
      `insert into public.jovatax_beta_invitations (email, token_hash, expires_at, role, status)\n` +
        `values (${JSON.stringify(r.email)}, '${r.token_hash}', (now() + interval '90 days'), '${r.role}', 'INVITED')\n` +
        `on conflict (token_hash) do nothing;`
    );
  }
  console.log("select public.jovatax_beta_slot_counts();");
  console.log("commit;");
  process.exit(0);
}

console.log(
  JSON.stringify(
    {
      capacity: { testers: 10, admins: 1, total: 11 },
      warning: "Codes locaux uniquement — pas de PII, pas pour de vrais testeurs externes.",
      roster: roster.map(({ id, label, role, email, status, code }) => ({
        id,
        label,
        role,
        email,
        status,
        code,
      })),
    },
    null,
    2
  )
);
