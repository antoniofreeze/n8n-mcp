export function jsonResult(data: unknown) {
  const structuredContent = isRecord(data) ? data : { result: data };

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    structuredContent,
  };
}

export function errorResult(message: string, details?: unknown) {
  const payload = details === undefined ? { error: message } : { error: message, details };

  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
