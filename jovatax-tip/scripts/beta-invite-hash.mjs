#!/usr/bin/env node
/**
 * Calcule le SHA-256 hex d'un code d'invitation (même algo que l'app + Edge).
 * Usage: node scripts/beta-invite-hash.mjs "votre-code-secret"
 * Ne commitez jamais le code en clair — seulement le hash en base.
 */
import { createHash } from "node:crypto";

const code = process.argv[2];
if (!code || code.length < 8) {
  console.error("Usage: node scripts/beta-invite-hash.mjs \"code-invitation-min-8-car\"");
  process.exit(1);
}
const hash = createHash("sha256").update(code.trim()).digest("hex");
console.log(hash);
