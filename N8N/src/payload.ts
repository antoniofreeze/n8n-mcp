export const REQUIRED_TEXT_FIELDS = ["tema", "piattaforma", "tono", "cta", "caption", "fileName"] as const;
export const CANVA_REFERENCE_FIELDS = ["canvaDesignId", "canvaDesignLink"] as const;
export const PAYLOAD_FIELDS = [...REQUIRED_TEXT_FIELDS, ...CANVA_REFERENCE_FIELDS] as const;

export type RequiredTextField = (typeof REQUIRED_TEXT_FIELDS)[number];
export type CanvaReferenceField = (typeof CANVA_REFERENCE_FIELDS)[number];

export type ToolPayload = Record<RequiredTextField, string> &
  Record<CanvaReferenceField, string | null>;

export type WebhookResult = {
  success: boolean;
  status: number;
  message: string;
  responseBody?: unknown;
};

export function buildResult(
  success: boolean,
  status: number,
  message: string,
  responseBody?: unknown,
): WebhookResult {
  const result: WebhookResult = { success, status, message };
  if (responseBody !== undefined) result.responseBody = responseBody;
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeNullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? value : null;
}

export function validatePayload(
  input: unknown,
): { ok: true; payload: ToolPayload } | { ok: false; result: WebhookResult } {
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
      tema: input.tema as string,
      piattaforma: input.piattaforma as string,
      tono: input.tono as string,
      cta: input.cta as string,
      caption: input.caption as string,
      fileName: input.fileName as string,
      canvaDesignId,
      canvaDesignLink,
    },
  };
}
