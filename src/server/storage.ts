import { createHash } from "crypto";
import { put, del } from "@vercel/blob";
import { mkdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { enterpriseConfig } from "@/server/config";

export type StoredObject = {
  url: string;
  storageKey: string;
  private: boolean;
  sha256: string;
};

export async function storePrivateDocument(
  buffer: Buffer,
  fileName: string,
  opts?: { access?: "public" | "private" }
): Promise<StoredObject> {
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const maxBytes = enterpriseConfig.maxUploadMb * 1024 * 1024;
  if (buffer.length > maxBytes) {
    throw new Error(`UPLOAD_TOO_LARGE: max ${enterpriseConfig.maxUploadMb}MB`);
  }

  const key = `claims/${Date.now()}-${sha256.slice(0, 12)}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  if (enterpriseConfig.blobEnabled) {
    const blob = await put(key, buffer, {
      access: "public",
      token: process.env.BLOB_READ_WRITE_TOKEN,
      addRandomSuffix: false,
    });
    return {
      url: blob.url,
      storageKey: blob.pathname,
      private: opts?.access === "private",
      sha256,
    };
  }

  const dir = path.join(process.cwd(), ".uploads");
  await mkdir(dir, { recursive: true });
  const storageKey = key.replace(/\//g, "__");
  await writeFile(path.join(dir, storageKey), buffer);
  return {
    url: `/api/uploads/${storageKey}`,
    storageKey,
    private: true,
    sha256,
  };
}

export async function deleteStoredDocument(storageKey: string) {
  if (enterpriseConfig.blobEnabled && process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      await del(storageKey, { token: process.env.BLOB_READ_WRITE_TOKEN });
    } catch {
      // best-effort
    }
    return;
  }
  try {
    await unlink(path.join(process.cwd(), ".uploads", storageKey));
  } catch {
    // ignore
  }
}
