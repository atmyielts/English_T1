// Lesson videos kept in Schood's own Amazon S3 storage.
//
// The browser sends the file straight to S3 with a presigned POST form. S3 itself checks the
// size and type, and the plain form needs no CORS rule on the bucket. S3 does not read video,
// so the length comes from the teacher's browser and is checked against the approved limit.
import { HeadBucketCommand, HeadObjectCommand, S3Client } from "npm:@aws-sdk/client-s3@3.1085.0";
import { createPresignedPost } from "npm:@aws-sdk/s3-presigned-post@3.1085.0";
import { deleteStorageRef, getS3Config, signStorageRef } from "../_shared/media-storage.ts";

export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const UPLOAD_SECONDS = 60 * 60;
// Long enough to watch a lesson to the end: the player keeps asking for the same address.
export const PLAYBACK_SECONDS = 4 * 60 * 60;

// Formats every current browser can play.
const EXTENSIONS: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };

export const videoExtension = (contentType: string): string | null => EXTENSIONS[contentType.trim().toLowerCase()] ?? null;

export const videoKey = (academyId: string, extension: string): string => `academy-video/${academyId}/${crypto.randomUUID()}.${extension}`;

export const s3Health = () => {
  const fields = Object.fromEntries(
    ["S3_BUCKET", "S3_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]
      .map((key) => [key.toLowerCase(), Boolean(String(Deno.env.get(key) ?? "").trim())]),
  );
  return { provider: "s3" as const, configured: Object.values(fields).every(Boolean), fields };
};

const connect = () => {
  const config = getS3Config();
  if (!config) throw new Error("VIDEO_HOSTING_NOT_CONFIGURED");
  const client = new S3Client({
    region: config.region,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey, sessionToken: config.sessionToken },
  });
  return { client, bucket: config.bucket };
};

export const testS3 = async (): Promise<void> => {
  const { client, bucket } = connect();
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
};

export const createS3Upload = async (key: string, contentType: string): Promise<{ url: string; fields: Record<string, string> }> => {
  const { client, bucket } = connect();
  return await createPresignedPost(client, {
    Bucket: bucket,
    Key: key,
    Conditions: [["content-length-range", 1, MAX_VIDEO_BYTES]],
    Fields: { "Content-Type": contentType },
    Expires: UPLOAD_SECONDS,
  });
};

/** Size of the stored file, or null while it has not arrived. */
export const s3VideoBytes = async (key: string): Promise<number | null> => {
  const { client, bucket } = connect();
  try {
    return Number((await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))).ContentLength ?? 0);
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
};

const ref = (key: string) => ({ provider: "s3", bucket: getS3Config({ required: true })!.bucket, path: key });

export const s3PlaybackUrl = (sb: unknown, key: string): Promise<string | null> => signStorageRef(sb, ref(key), PLAYBACK_SECONDS, { route: "academy-video" });

export const deleteS3Video = (sb: unknown, key: string): Promise<void> => deleteStorageRef(sb, ref(key), { route: "academy-video" });

/** What a stored file becomes, given the length its uploader's browser measured. */
export const s3VideoState = (bytes: number | null, durationSeconds: number | null, maxSeconds: number | null):
  | { status: "uploading" }
  | { status: "failed" | "blocked"; code: string; message: string }
  | { status: "ready"; durationSeconds: number } => {
  if (bytes === null) return { status: "uploading" };
  if (!bytes) return { status: "failed", code: "EMPTY_FILE", message: "The uploaded file is empty" };
  if (!durationSeconds) return { status: "failed", code: "VIDEO_UNREADABLE", message: "This file could not be read as a video" };
  if (maxSeconds && durationSeconds > maxSeconds) {
    return { status: "blocked", code: "ASSET_DURATION_QUOTA", message: "Uploaded video exceeded its approved duration" };
  }
  return { status: "ready", durationSeconds };
};
