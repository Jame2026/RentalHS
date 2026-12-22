import { Client } from "minio";

// One bucket. Anyone may read public/; everything under private/ is reached
// only through the application, after a permission check.
type Store = { client: Client; bucket: string; publicUrl: string };
let store: Store | undefined;

function connect(): Store {
  if (store) return store;
  const {
    MINIO_ENDPOINT,
    MINIO_BUCKET,
    MINIO_ACCESS_KEY,
    MINIO_SECRET_KEY,
    MINIO_REGION,
    MINIO_PUBLIC_URL,
  } = process.env;
  if (
    !MINIO_ENDPOINT ||
    !MINIO_BUCKET ||
    !MINIO_ACCESS_KEY ||
    !MINIO_SECRET_KEY
  )
    throw new Error("File storage is not set up: see MINIO_* in docs/setup.md");
  const url = new URL(MINIO_ENDPOINT);
  const useSSL = url.protocol === "https:";
  store = {
    client: new Client({
      endPoint: url.hostname,
      port: Number(url.port) || (useSSL ? 443 : 80),
      useSSL,
      accessKey: MINIO_ACCESS_KEY,
      secretKey: MINIO_SECRET_KEY,
      // Set, so the client never has to ask the server for it.
      region: MINIO_REGION || "us-east-1",
    }),
    bucket: MINIO_BUCKET,
    publicUrl: (MINIO_PUBLIC_URL || `${url.origin}/${MINIO_BUCKET}`).replace(
      /\/+$/,
      "",
    ),
  };
  return store;
}

export async function putObject(key: string, bytes: Uint8Array, type: string) {
  const { client, bucket } = connect();
  await client.putObject(bucket, key, Buffer.from(bytes), bytes.length, {
    "Content-Type": type,
    // Keys are never reused, so a published copy can be cached for good.
    "Cache-Control": "public, max-age=31536000, immutable",
  });
}

export async function readObject(key: string) {
  const { client, bucket } = connect();
  return Buffer.concat(await (await client.getObject(bucket, key)).toArray());
}

export async function copyObject(from: string, to: string) {
  const { client, bucket } = connect();
  await client.copyObject(bucket, to, `/${bucket}/${from}`);
}

/** Succeeds when the object is already gone. */
export async function removeObject(key: string) {
  const { client, bucket } = connect();
  await client.removeObject(bucket, key);
}

/** The address of an object under public/. */
export const publicUrl = (key: string) => `${connect().publicUrl}/${key}`;

/**
 * Lets anyone read public/ and nothing else; listing stays closed. Refuses to
 * replace rules somebody else set.
 */
export async function openPublicFolder() {
  const { client, bucket } = connect();
  const wanted = {
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "PublicFolder",
        Effect: "Allow",
        Principal: { AWS: ["*"] },
        Action: ["s3:GetObject"],
        Resource: [`arn:aws:s3:::${bucket}/public/*`],
      },
    ],
  };
  const current = await client.getBucketPolicy(bucket).catch((error) => {
    if (error?.code === "NoSuchBucketPolicy") return null;
    throw error;
  });
  if (current) {
    const rules = JSON.parse(current).Statement;
    if (rules.length === 1 && rules[0].Sid === "PublicFolder") return "ready";
    throw new Error("The bucket already has other access rules");
  }
  await client.setBucketPolicy(bucket, JSON.stringify(wanted));
  return "opened";
}
