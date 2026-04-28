export const REQUIRED_TEXT_FIELDS = ["tema", "piattaforma", "tono", "cta", "caption", "fileName"];
export const CANVA_REFERENCE_FIELDS = ["canvaDesignId", "canvaDesignLink"];
export const PAYLOAD_FIELDS = [...REQUIRED_TEXT_FIELDS, ...CANVA_REFERENCE_FIELDS];

export function buildResult(success, status, message, responseBody) {
  const result = { success, status, message };
  if (responseBody !== undefined) result.responseBody = responseBody;
  return result;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeNullableString(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? value : null;
}

export function validatePayload(input) {
  if (!isRecord(input)) {
    return {
      ok: false,
      result: buildResult(false, 400, "Input non valido: il payload deve essere un oggetto JSON."),
    };
  }
  const invalidTextFields = REQUIRED_TEXT_FIELDS.filter((field) => {
    const value = input[field];
    return typeof value !== "string" || value.trim().length === 0;
  });
  if (invalidTextFields.length > 0) {
    return {
      ok: false,
      result: buildResult(
        false,
        400,
        `Input non valido: campi mancanti, vuoti o non stringa: ${invalidTextFields.join(", ")}.`,
      ),
    };
  }
  const canvaDesignId = normalizeNullableString(input.canvaDesignId);
  const canvaDesignLink = normalizeNullableString(input.canvaDesignLink);
  if (!canvaDesignId && !canvaDesignLink) {
    return {
      ok: false,
      result: buildResult(
        false,
        400,
        "Input non valido: devi fornire almeno uno tra canvaDesignId e canvaDesignLink.",
      ),
    };
  }
  return {
    ok: true,
    payload: {
      tema: input.tema,
      piattaforma: input.piattaforma,
      tono: input.tono,
      cta: input.cta,
      caption: input.caption,
      fileName: input.fileName,
      canvaDesignId,
      canvaDesignLink,
    },
  };
}
