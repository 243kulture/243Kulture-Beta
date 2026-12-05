import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("./config.js", () => ({
  isPeppolEdgeEnabled: () => true,
  isPeppolOperational: () => true,
  peppolReadiness: () => ({ ready: true, missing: [] }),
  getPeppolConfig: () => ({ edgeEnabled: true }),
}));

vi.mock("./peppolClient.js", () => ({
  invokePeppolSend: vi.fn(),
  invokePeppolParticipantLookup: vi.fn(),
  invokePeppolStatus: vi.fn(),
}));

import { invokePeppolSend } from "./peppolClient.js";
import { transmitPeppolInvoice } from "./peppolService.js";

const validInput = {
  invoice: { id: "F-SEC-1", client: "A", numeroEntreprise: "BE0437.295.202", ht: 500, tva: 21, objet: "S" },
  seller: { enterpriseNumber: "BE0563.846.944", name: "Moi", street: "Rue 1", city: "Bruxelles", postalZone: "1000" },
};

describe("Peppol security — VITE_PEPPOL_EDGE_ENABLED ne contourne pas le backend", () => {
  beforeEach(() => {
    vi.mocked(invokePeppolSend).mockReset();
  });

  it("503 / secrets AP manquants → BLOCKED malgré edge activé", async () => {
    vi.mocked(invokePeppolSend).mockResolvedValue({
      ok: false,
      status: 503,
      blocked: true,
      actionRequired: "BLOCKED — ACTION REQUIRED: set PEPPOL_BILLIT_API_KEY",
    });
    const tx = await transmitPeppolInvoice(validInput);
    expect(tx.outcome).toBe("BLOCKED");
    expect(tx.peppolStatus).toBe("emission_blocked");
    expect(tx.apMessageId).toBeUndefined();
  });

  it("200 sans apMessageId → BLOCKED (pas de faux succès)", async () => {
    vi.mocked(invokePeppolSend).mockResolvedValue({
      ok: true,
      status: 200,
      peppolStatus: "submitted",
    });
    const tx = await transmitPeppolInvoice(validInput);
    expect(tx.outcome).toBe("BLOCKED");
    expect(tx.peppolStatus).not.toBe("delivered");
    expect(tx.reason).toMatch(/identifiant Access Point/i);
  });

  it("200 avec apMessageId réel → SUBMITTED", async () => {
    vi.mocked(invokePeppolSend).mockResolvedValue({
      ok: true,
      status: 200,
      peppolStatus: "submitted",
      apMessageId: "billit-msg-sandbox-abc123",
      transmissionId: "tx-uuid-1",
    });
    const tx = await transmitPeppolInvoice(validInput);
    expect(tx.outcome).toBe("SUBMITTED");
    expect(tx.apMessageId).toBe("billit-msg-sandbox-abc123");
    expect(tx.peppolStatus).toBe("submitted");
  });
});
