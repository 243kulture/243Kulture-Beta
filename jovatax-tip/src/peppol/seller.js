// @ts-check
import { getValue } from "../engine/profile.js";
import { isValidBelgianEnterpriseDigits } from "./validation.js";

const beDigits = (n) => (n || "").replace(/\D/g, "").replace(/^BE/i, "");

/**
 * Identité vendeur pour Peppol (profil + saisie UI).
 * @param {{ enterpriseNumber?: string, name?: string, vatNumber?: string, street?: string, city?: string, postalZone?: string }} seller
 * @param {any} [profile]
 */
export function normalizePeppolSeller(seller = {}, profile) {
  const kbo = beDigits(seller.enterpriseNumber || getValue(profile, "identity.enterpriseNumber") || "");
  const vat = beDigits(seller.vatNumber || getValue(profile, "identity.vatNumber") || "") || kbo;
  return {
    enterpriseNumber: kbo ? `BE${kbo}` : "",
    vatNumber: vat ? (String(vat).startsWith("BE") ? vat : `BE${vat}`) : "",
    name: seller.name || getValue(profile, "identity.legalName") || "Vendeur",
    street: seller.street || getValue(profile, "identity.addressStreet") || "",
    city: seller.city || getValue(profile, "identity.addressCity") || "",
    postalZone: seller.postalZone || getValue(profile, "identity.addressPostal") || "",
    country: seller.country || "BE",
  };
}

/** @param {ReturnType<typeof normalizePeppolSeller>} seller */
export function sellerPeppolReadiness(seller) {
  const missing = [];
  const kbo = beDigits(seller.enterpriseNumber);
  if (!kbo) missing.push("identity.enterpriseNumber (KBO vendeur)");
  else if (kbo.length === 10 && !isValidBelgianEnterpriseDigits(kbo)) {
    missing.push("identity.enterpriseNumber (checksum BCE/KBO invalide)");
  }
  if (!seller.name?.trim()) missing.push("identity.legalName");
  if (!seller.street?.trim()) missing.push("identity.addressStreet");
  if (!seller.city?.trim()) missing.push("identity.addressCity");
  if (!seller.postalZone?.trim()) missing.push("identity.addressPostal");
  return { ready: missing.length === 0, missing };
}
