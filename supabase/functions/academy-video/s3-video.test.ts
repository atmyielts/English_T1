import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("S3_BUCKET", "test-bucket");
Deno.env.set("S3_REGION", "ap-southeast-2");
Deno.env.set("AWS_ACCESS_KEY_ID", "AKIATEST");
Deno.env.set("AWS_SECRET_ACCESS_KEY", "test-only");
const { createS3Upload, MAX_VIDEO_BYTES, s3Health, s3VideoState, videoExtension, videoKey } = await import("./s3-video.ts");

Deno.test("only formats every browser plays are accepted", () => {
  assertEquals(videoExtension("video/mp4"), "mp4");
  assertEquals(videoExtension("VIDEO/WEBM"), "webm");
  assertEquals(videoExtension("video/x-msvideo"), null);
  assertEquals(videoExtension("text/html"), null);
});

Deno.test("each upload gets its own place under its academy", () => {
  assert(/^academy-video\/a1\/[0-9a-f-]{36}\.mp4$/.test(videoKey("a1", "mp4")));
  assert(videoKey("a1", "mp4") !== videoKey("a1", "mp4"));
});

Deno.test("the upload form fixes the place, type and size", async () => {
  const { url, fields } = await createS3Upload("academy-video/a1/x.mp4", "video/mp4");
  assert(url.includes("test-bucket") && url.includes("ap-southeast-2"));
  assertEquals(fields.key, "academy-video/a1/x.mp4");
  assertEquals(fields["Content-Type"], "video/mp4");
  const policy = JSON.parse(atob(fields.Policy)) as { conditions: unknown[] };
  const conditions = policy.conditions.map((row) => JSON.stringify(row));
  assert(conditions.includes(JSON.stringify(["content-length-range", 1, MAX_VIDEO_BYTES])));
  assert(conditions.includes(JSON.stringify({ key: "academy-video/a1/x.mp4" })));
  assert(!JSON.stringify(fields).includes("test-only"));
});

Deno.test("a stored file becomes ready only when it is whole, readable and short enough", () => {
  assertEquals(s3VideoState(null, 60, 600).status, "uploading");
  assertEquals(s3VideoState(0, 60, 600).status, "failed");
  assertEquals(s3VideoState(10, null, 600).status, "failed");
  assertEquals(s3VideoState(10, 601, 600).status, "blocked");
  assertEquals(s3VideoState(10, 600, 600), { status: "ready", durationSeconds: 600 });
});

Deno.test("health names what is missing, never a value", () => {
  assertEquals(s3Health().configured, true);
  Deno.env.delete("S3_BUCKET");
  assertEquals(s3Health().configured, false);
  assertEquals(s3Health().fields.s3_bucket, false);
  Deno.env.set("S3_BUCKET", "test-bucket");
});
