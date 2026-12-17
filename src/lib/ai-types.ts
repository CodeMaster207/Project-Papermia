/** A provider-neutral request. Each provider adapter turns it into that provider's own format. */
export type Part = { type: "text"; text: string } | { type: "image"; mime: string; data: string }

export type GenerateRequest = {
  system?: string
  /** Text and images in reading order */
  parts: Part[]
  /** Ask for a JSON reply (the reply is still validated by the caller) */
  json?: boolean
  maxTokens?: number
}

export const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
