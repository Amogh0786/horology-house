import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { BadRequestError, ServiceUnavailableError } from "@/lib/errors";

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function detectImageMagicMime(buffer: Buffer): AllowedImageMime | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString("ascii");
  const webp = buffer.subarray(8, 12).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return "image/webp";
  }

  return null;
}

export function validateImageUploadPayload(params: { declaredMime: string; buffer: Buffer }): {
  mime: AllowedImageMime;
  ext: string;
} {
  if (params.buffer.length === 0) {
    throw new BadRequestError("Uploaded image file is empty.");
  }
  if (params.buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new BadRequestError("Image size must not exceed 5 MB.");
  }
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(params.declaredMime)) {
    throw new BadRequestError("Only JPEG, PNG, and WebP images are permitted.");
  }

  const detectedMime = detectImageMagicMime(params.buffer);
  if (!detectedMime || detectedMime !== params.declaredMime) {
    throw new BadRequestError(
      "File content does not match the declared image format. Upload a valid JPEG, PNG, or WebP.",
    );
  }

  return { mime: detectedMime, ext: MIME_TO_EXT[detectedMime] };
}

export interface StoredImageResult {
  url: string;
  provider: "local" | "cloudinary" | "uploadthing";
  mime: AllowedImageMime;
  sizeBytes: number;
}

async function uploadToLocal(
  buffer: Buffer,
  ext: string,
  mime: AllowedImageMime,
): Promise<StoredImageResult> {
  if (env.NODE_ENV === "production" && !env.ALLOW_LOCAL_UPLOADS_IN_PROD) {
    throw new ServiceUnavailableError(
      "Local image storage is disabled in production. Configure Cloudinary or UploadThing.",
    );
  }

  const filename = `${randomUUID()}.${ext}`;
  const targetDir = path.join(process.cwd(), "public", "uploads", "watches");
  await mkdir(targetDir, { recursive: true });
  await writeFile(path.join(targetDir, filename), buffer);

  return {
    url: `/uploads/watches/${filename}`,
    provider: "local",
    mime,
    sizeBytes: buffer.length,
  };
}

async function uploadToCloudinary(
  buffer: Buffer,
  ext: string,
  mime: AllowedImageMime,
): Promise<StoredImageResult> {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new ServiceUnavailableError("Cloudinary credentials are incomplete.");
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = "horology-house/watches";
  const publicId = randomUUID();
  const paramsToSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
  // Cloudinary REST API natively accepts 64-char hex SHA-256 signatures.
  const signature = createHash("sha256").update(paramsToSign).digest("hex");

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(buffer)], { type: mime }), `${publicId}.${ext}`);
  form.append("api_key", env.CLOUDINARY_API_KEY);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("public_id", publicId);
  form.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    {
      method: "POST",
      body: form,
    },
  );

  if (!response.ok) {
    throw new ServiceUnavailableError("Cloud image upload failed. Please try again.");
  }

  const json = (await response.json()) as { secure_url?: string };
  if (!json.secure_url) {
    throw new ServiceUnavailableError("Cloudinary response did not include a secure URL.");
  }

  return {
    url: json.secure_url,
    provider: "cloudinary",
    mime,
    sizeBytes: buffer.length,
  };
}

async function uploadToUploadThing(
  buffer: Buffer,
  ext: string,
  mime: AllowedImageMime,
): Promise<StoredImageResult> {
  if (!env.UPLOADTHING_TOKEN) {
    throw new ServiceUnavailableError("UPLOADTHING_TOKEN is not configured.");
  }

  const filename = `${randomUUID()}.${ext}`;
  const prepareRes = await fetch("https://api.uploadthing.com/v6/uploadFiles", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Uploadthing-Api-Key": env.UPLOADTHING_TOKEN,
    },
    body: JSON.stringify({
      files: [{ name: filename, size: buffer.length, type: mime }],
      acl: "public-read",
      contentDisposition: "inline",
    }),
  });

  if (!prepareRes.ok) {
    throw new ServiceUnavailableError("UploadThing pre-flight request failed.");
  }

  const prepareJson = (await prepareRes.json()) as {
    data?: { url?: string; fields?: Record<string, string>; fileUrl?: string }[];
  };
  const slot = prepareJson.data?.[0];
  if (!slot?.url || !slot.fileUrl) {
    throw new ServiceUnavailableError("UploadThing did not return an upload target.");
  }

  const form = new FormData();
  for (const [k, v] of Object.entries(slot.fields ?? {})) {
    form.append(k, v);
  }
  form.append("file", new Blob([new Uint8Array(buffer)], { type: mime }), filename);

  const putRes = await fetch(slot.url, { method: "POST", body: form });
  if (!putRes.ok) {
    throw new ServiceUnavailableError("UploadThing file transfer failed.");
  }

  return {
    url: slot.fileUrl,
    provider: "uploadthing",
    mime,
    sizeBytes: buffer.length,
  };
}

export async function storeValidatedWatchImage(params: {
  declaredMime: string;
  buffer: Buffer;
}): Promise<StoredImageResult> {
  const { mime, ext } = validateImageUploadPayload(params);

  if (env.IMAGE_STORAGE_PROVIDER === "cloudinary") {
    return uploadToCloudinary(params.buffer, ext, mime);
  }
  if (env.IMAGE_STORAGE_PROVIDER === "uploadthing") {
    return uploadToUploadThing(params.buffer, ext, mime);
  }
  return uploadToLocal(params.buffer, ext, mime);
}
