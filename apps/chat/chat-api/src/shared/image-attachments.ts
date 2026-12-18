export const IMAGE_MEDIA_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];

export type ImageAttachment = {
  mediaType: ImageMediaType;
  data: string;
};

export const MAX_IMAGE_ATTACHMENTS = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function isImageMediaType(value: unknown): value is ImageMediaType {
  return (
    typeof value === "string" &&
    (IMAGE_MEDIA_TYPES as readonly string[]).includes(value)
  );
}

function matchesSignature(bytes: Buffer, mediaType: ImageMediaType): boolean {
  switch (mediaType) {
    case "image/png":
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/jpeg":
      return (
        bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
      );
    case "image/gif":
      return (
        bytes.subarray(0, 6).equals(Buffer.from("GIF87a")) ||
        bytes.subarray(0, 6).equals(Buffer.from("GIF89a"))
      );
    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes.subarray(0, 4).equals(Buffer.from("RIFF")) &&
        bytes.subarray(8, 12).equals(Buffer.from("WEBP"))
      );
  }
}

export function normalizeAttachments(
  raw: unknown,
): { ok: true; attachments: ImageAttachment[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, attachments: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: "attachments must be an array" };
  }
  if (raw.length > MAX_IMAGE_ATTACHMENTS) {
    return {
      ok: false,
      error: `Attach at most ${MAX_IMAGE_ATTACHMENTS} images`,
    };
  }

  const attachments: ImageAttachment[] = [];
  for (const [index, value] of raw.entries()) {
    const field = `attachments[${index}]`;
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: `${field} must be an object` };
    }
    const item = value as { mediaType?: unknown; data?: unknown };
    if (!isImageMediaType(item.mediaType)) {
      return {
        ok: false,
        error: `${field}.mediaType must be one of ${IMAGE_MEDIA_TYPES.join(", ")}`,
      };
    }
    if (typeof item.data !== "string") {
      return { ok: false, error: `${field}.data must be base64 text` };
    }
    const data = item.data.trim();
    if (
      data === "" ||
      data.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
    ) {
      return { ok: false, error: `${field}.data must be valid base64` };
    }
    const bytes = Buffer.from(data, "base64");
    if (bytes.length === 0) {
      return { ok: false, error: `${field}.data is empty` };
    }
    if (bytes.length > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        error: `${field} exceeds the ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB image limit`,
      };
    }
    if (!matchesSignature(bytes, item.mediaType)) {
      return {
        ok: false,
        error: `${field} content does not match ${item.mediaType}`,
      };
    }
    attachments.push({ mediaType: item.mediaType, data });
  }
  return { ok: true, attachments };
}

/** Read stored JSON attachments without re-decoding image bytes. */
export function storedImageAttachments(value: unknown): ImageAttachment[] {
  if (!Array.isArray(value)) return [];
  const attachments: ImageAttachment[] = [];
  for (const item of value) {
    if (item == null || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    const { mediaType, data } = item as {
      mediaType?: unknown;
      data?: unknown;
    };
    if (
      !isImageMediaType(mediaType) ||
      typeof data !== "string" ||
      data === ""
    ) {
      continue;
    }
    attachments.push({ mediaType, data });
  }
  return attachments;
}

export type AnthropicContentBlock =
  | { type: "text"; text: string }
  | {
      type: "image";
      source: { type: "base64"; media_type: ImageMediaType; data: string };
    };

export function anthropicContent(
  text: string,
  attachments: ImageAttachment[],
): string | AnthropicContentBlock[] {
  if (attachments.length === 0) return text;
  const blocks: AnthropicContentBlock[] = attachments.map((attachment) => ({
    type: "image",
    source: {
      type: "base64",
      media_type: attachment.mediaType,
      data: attachment.data,
    },
  }));
  if (text.trim() !== "") blocks.push({ type: "text", text });
  return blocks;
}
