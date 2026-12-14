import { randomUUID } from "node:crypto";
import { writeFile, lstat } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import sharp from "sharp";

const receive = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 16 },
}).single("profileImage");

export function receivePicture(req, res, next) {
  receive(req, res, async error => {
    if (error || req.file?.truncated) {
      return res.status(error?.code === "LIMIT_FILE_SIZE" ? 413 : 400)
        .json({ message: "Choose one JPEG or PNG image up to 5 MB." });
    }
    if (!req.file) return next();
    try {
      const { originalname, mimetype, buffer } = req.file;
      const image = sharp(buffer, { limitInputPixels: 40000000, failOn: "warning" });
      const { format } = await image.metadata();
      const ext = path.extname(originalname).toLowerCase();
      if (!(format === "jpeg" && [".jpg", ".jpeg"].includes(ext) ||
            format === "png" && ext === ".png") || mimetype !== "image/" + format) {
        throw new Error("Invalid image");
      }
      // Decode and re-encode before storage, stripping metadata and trailing data.
      req.file.buffer = await image.rotate().resize(1024, 1024, {
        fit: "inside", withoutEnlargement: true,
      }).toBuffer();
      req.file.filename = randomUUID() + ext;
    } catch {
      return res.status(400).json({ message: "Choose a valid JPEG or PNG image." });
    }
    next();
  });
}

export async function savePicture(directory, file) {
  await writeFile(path.join(directory, file.filename), file.buffer, { flag: "wx" });
  return "/uploads/" + file.filename;
}

export function registerFiles(app, requireAuth, query, directory) {
  app.get("/api/profile-images/:name", requireAuth, async (req, res) => {
    const { name } = req.params;
    // Accept both legacy Multer names and new UUIDs, never arbitrary paths.
    if (!/^(?:\d+-\d+|[a-f0-9-]{36})\.(png|jpe?g)$/i.test(name)) return res.sendStatus(404);
    try {
      const result = await query(
        `SELECT 1 FROM profiles WHERE profile_image_url = $1
         AND (id = $2 OR lower(role) = 'faculty')
         AND NOT EXISTS (SELECT 1 FROM documents WHERE file_path = $1)
         AND NOT EXISTS (SELECT 1 FROM gmail_attachments WHERE file_path = $1)`,
        ["/uploads/" + name, req.user.id]
      );
      if (!result.rows.length) return res.sendStatus(404);
      const file = path.join(directory, name);
      if (!(await lstat(file)).isFile()) return res.sendStatus(404);
      const { format } = await sharp(file).metadata();
      if (!["jpeg", "png"].includes(format)) return res.sendStatus(404);
      res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
      res.type("image/" + format).sendFile(file, err => {
        if (err && !res.headersSent) res.sendStatus(404);
      });
    } catch {
      res.sendStatus(404);
    }
  });

  // Preserve authorized document and attachment links without a public file tree.
  app.get("/api/private-files/:name", requireAuth, async (req, res) => {
    const { name } = req.params;
    if (!name || /[\\/:\x00]/.test(name) || name.startsWith(".")) return res.sendStatus(404);
    try {
      const result = await query(
        `SELECT 1 FROM documents WHERE file_path = $1 AND user_id = $2
         UNION ALL SELECT 1 FROM gmail_attachments a JOIN gmail_emails m
         ON a.gmail_message_id = m.id WHERE a.file_path = $1 AND m.user_id = $2
         UNION ALL SELECT 1 WHERE $1 = '/uploads/madhu.pdf'
         AND NOT EXISTS (SELECT 1 FROM documents WHERE file_path = $1)
         AND NOT EXISTS (SELECT 1 FROM gmail_attachments WHERE file_path = $1)`,
        ["/uploads/" + name, req.user.id]
      );
      // The faculty page has one explicitly shared, bundled resume.
      if (!result.rows.length) return res.sendStatus(404);
      const file = path.join(directory, name);
      if (!(await lstat(file)).isFile()) return res.sendStatus(404);
      res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
      res.download(file, err => {
        if (err && !res.headersSent) res.sendStatus(404);
      });
    } catch {
      res.sendStatus(404);
    }
  });
}
