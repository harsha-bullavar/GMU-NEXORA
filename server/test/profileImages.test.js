import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import sharp from "sharp";
import { receivePicture, registerFiles, savePicture } from "../src/profileImages.js";

test("isolated multipart avatar lifecycle", async t => {
  const dir = await mkdtemp(join(tmpdir(), "nexora-avatar-"));
  const app = express();
  let current;
  const auth = (req, res, next) => {
    if (!req.headers["x-fixture"]) return res.sendStatus(401);
    req.user = { id: "fixture" };
    next();
  };
  app.patch("/api/profile", auth, receivePicture, async (req, res) => {
    if (req.file) current = await savePicture(dir, req.file);
    res.json({ current });
  });
  registerFiles(app, auth, async (_, [file]) => ({ rows: file === current ? [{}] : [] }), dir);
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(async () => {
    server.close();
    await rm(dir, { recursive: true });
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const headers = { "x-fixture": "yes" };
  const upload = async (bytes, ext, type) => {
    const body = new FormData();
    body.append("profileImage", new Blob([bytes], { type }), "fixture." + ext);
    return fetch(base + "/api/profile", { method: "PATCH", body, headers });
  };
  const image = sharp({ create: { width: 24, height: 12, channels: 3, background: "blue" } });
  let previous;
  for (const ext of ["png", "jpg", "jpeg"]) {
    await t.test(ext + " upload, retrieval, refresh and replacement", async () => {
      const format = ext === "png" ? "png" : "jpeg";
      const type = "image/" + format;
      const result = await upload(await image.clone().toFormat(format).toBuffer(), ext, type);
      assert.equal(result.status, 200);
      const url = base + current.replace("/uploads/", "/api/profile-images/");
      assert.equal((await fetch(url)).status, 401);
      for (let i = 0; i < 2; i++) {
        const response = await fetch(url, { headers });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("content-type"), type);
        const decoded = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
        assert.equal(decoded.width, 24);
      }
      if (previous) assert.equal((await fetch(previous, { headers })).status, 404);
      previous = url;
    });
  }
  await t.test("reject spoofed content, wrong extension, oversize uploads and document paths", async () => {
    assert.equal((await upload("not an image", "png", "image/png")).status, 400);
    assert.equal((await upload(await image.png().toBuffer(), "jpg", "image/jpeg")).status, 400);
    assert.equal((await upload(new Uint8Array(5242881), "png", "image/png")).status, 413);
    assert.equal((await fetch(base + "/api/profile-images/123-456.pdf", { headers })).status, 404);
    assert.equal((await fetch(previous, { headers })).status, 200);
  });
});
