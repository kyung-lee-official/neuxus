/**
 * Aliyun OSS storage for temporary knowledge-base uploads.
 *
 * Raw files live under `neuxus/json-import/<kbId>/<uploadId>.<format>`.
 * Credentials and bucket configuration come from the `ALIYUN_OSS_*` env vars.
 */

import OSS from "ali-oss";

const OBJECT_PREFIX = "neuxus/json-import/";
const UPLOAD_TIMEOUT_MS = 60_000;
const READ_TIMEOUT_MS = 60_000;
const DELETE_TIMEOUT_MS = 15_000;

type OssConfig = {
  accessKeyId: string;
  accessKeySecret: string;
  region: string;
  bucket: string;
};

function readOssConfig(): OssConfig | null {
  const accessKeyId = process.env.ALIYUN_OSS_ACCESS_KEY_ID?.trim() ?? "";
  const accessKeySecret = process.env.ALIYUN_OSS_ACCESS_SECRET?.trim() ?? "";
  const rawRegion = process.env.ALIYUN_OSS_REGION?.trim() ?? "";
  const bucket = process.env.ALIYUN_OSS_BUCKET?.trim() ?? "";
  if (!accessKeyId || !accessKeySecret || !rawRegion || !bucket) return null;
  const region = rawRegion.startsWith("oss-") ? rawRegion : `oss-${rawRegion}`;
  return { accessKeyId, accessKeySecret, region, bucket };
}

/** True when all four OSS env vars are set. */
export function isUploadStorageConfigured(): boolean {
  return readOssConfig() !== null;
}

export function buildUploadObjectKey(
  knowledgeBaseId: string,
  uploadId: string,
  format: "json" | "jsonl",
): string {
  return `${OBJECT_PREFIX}${knowledgeBaseId}/${uploadId}.${format}`;
}

let client: OSS | null = null;
let clientConfigKey = "";

function getClient(): OSS {
  const config = readOssConfig();
  if (!config) {
    throw new Error("Aliyun OSS upload storage is not configured");
  }
  const configKey = [
    config.accessKeyId,
    config.accessKeySecret,
    config.region,
    config.bucket,
  ].join("\u0000");
  if (!client || clientConfigKey !== configKey) {
    client = new OSS({
      accessKeyId: config.accessKeyId,
      accessKeySecret: config.accessKeySecret,
      region: config.region,
      bucket: config.bucket,
      secure: true,
      timeout: UPLOAD_TIMEOUT_MS,
    });
    clientConfigKey = configKey;
  }
  return client;
}

/** Upload an object to OSS. */
export async function putUploadObject(
  objectKey: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  await getClient().put(objectKey, Buffer.from(bytes), {
    mime: contentType,
    timeout: UPLOAD_TIMEOUT_MS,
  });
}

/** Read an uploaded object as UTF-8 text. */
export async function getUploadObjectText(objectKey: string): Promise<string> {
  const result = await getClient().get(objectKey, { timeout: READ_TIMEOUT_MS });
  const content: unknown = result.content;
  if (typeof content === "string") return content;
  if (Buffer.isBuffer(content)) return content.toString("utf8");
  if (content instanceof Uint8Array)
    return Buffer.from(content).toString("utf8");
  throw new Error("Unexpected OSS object content type");
}

/** Best-effort delete for rollback and later cleanup. */
export async function deleteUploadObject(objectKey: string): Promise<void> {
  await getClient().delete(objectKey, { timeout: DELETE_TIMEOUT_MS });
}
