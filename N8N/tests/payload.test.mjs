import test from "node:test";
import assert from "node:assert/strict";
import { validatePayload } from "../dist/payload.js";

function basePayload(overrides = {}) {
  return {
    tema: "Lancio promo primavera",
    piattaforma: "Instagram",
    tono: "amichevole",
    cta: "Prenota ora",
    caption: "Caption finale approvata.",
    fileName: "promo-primavera.png",
    canvaDesignId: null,
    canvaDesignLink: null,
    ...overrides,
  };
}

test("successo con canvaDesignId presente", () => {
  const result = validatePayload(basePayload({ canvaDesignId: "DAGabc123" }));

  assert.equal(result.ok, true);
  assert.equal(result.payload.canvaDesignId, "DAGabc123");
  assert.equal(result.payload.canvaDesignLink, null);
});

test("successo con canvaDesignLink presente", () => {
  const result = validatePayload(
    basePayload({ canvaDesignLink: "https://www.canva.com/design/DAGabc123/view" }),
  );

  assert.equal(result.ok, true);
  assert.equal(result.payload.canvaDesignId, null);
  assert.equal(result.payload.canvaDesignLink, "https://www.canva.com/design/DAGabc123/view");
});

test("successo con canvaDesignId e canvaDesignLink presenti", () => {
  const result = validatePayload(
    basePayload({
      canvaDesignId: "DAGabc123",
      canvaDesignLink: "https://www.canva.com/design/DAGabc123/view",
    }),
  );

  assert.equal(result.ok, true);
  assert.equal(result.payload.canvaDesignId, "DAGabc123");
  assert.equal(result.payload.canvaDesignLink, "https://www.canva.com/design/DAGabc123/view");
});

test("errore quando mancano canvaDesignId e canvaDesignLink", () => {
  const result = validatePayload(basePayload());

  assert.equal(result.ok, false);
  assert.equal(result.result.success, false);
  assert.equal(result.result.status, 400);
  assert.match(result.result.message, /almeno uno tra canvaDesignId e canvaDesignLink/);
});

test("errore quando caption e' vuota", () => {
  const result = validatePayload(basePayload({ caption: " ", canvaDesignId: "DAGabc123" }));

  assert.equal(result.ok, false);
  assert.equal(result.result.success, false);
  assert.equal(result.result.status, 400);
  assert.match(result.result.message, /caption/);
});

test("errore quando fileName e' vuoto", () => {
  const result = validatePayload(basePayload({ fileName: "", canvaDesignId: "DAGabc123" }));

  assert.equal(result.ok, false);
  assert.equal(result.result.success, false);
  assert.equal(result.result.status, 400);
  assert.match(result.result.message, /fileName/);
});
