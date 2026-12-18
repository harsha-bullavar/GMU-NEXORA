import { registerInstitution, verifier } from "./institution.js";
import { registerResources } from "./resources.js";
import { registerWorkspace } from "./workspaceRoutes.js";
import { recentWindow, recordActivity, registerDashboard } from "./dashboard.js";
import { registerAssistant, rateLimit } from "./assistantRoutes.js";
import { indexPdf } from "./pdfIndex.js";
import { receivePicture, registerFiles, savePicture } from "./profileImages.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { AuthError, clean, login, normalizeEmail, withCollegeId } from "./auth.js";
import { createAuthClient, supabaseAdmin } from "./supabaseClient.js";
import pool, { getClient, query } from "./postgresClient.js";
import { initializeDatabase } from "./initDb.js";
import gmailRoutes from './gmailRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, "../uploads");

// Create uploads directory if it doesn't exist
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log("✓ Uploads directory created");
}

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 4000);

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max
  fileFilter: (req, file, cb) => {
    const allowed = [".pdf", ".jpg", ".jpeg", ".png", ".gif", ".doc", ".docx", ".txt"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, images, and documents are allowed"));
    }
  },
});

// Initialize database on startup
await initializeDatabase();

app.use(cors({ origin: true }));
app.use(express.json());


const getBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  const [type, token] = authHeader.split(" ");
  return type === "Bearer" ? token : null;
};

const requireAuth = async (req, res, next) => {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ message: "Missing authentication token." });
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ message: "Please sign in again." });
    }

    req.user = data.user;
    next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Authentication failed." });
  }
};

registerFiles(app, requireAuth, query, uploadsDir);

app.get("/api/status", (_req, res) => {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  return res.json({
    ok: true,
    backend: "node",
    supabase: Boolean(supabaseUrl && supabaseKey),
  });
});
// Gmail integration routes
app.use('/api/gmail', gmailRoutes);

function authFailure(res, error) {
  if (error instanceof AuthError) return res.status(error.status).json({ message: error.message });
  return res.status(503).json({ message: "Authentication service unavailable. Please try again later." });
}

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { fullName, phone, role, password } = req.body;
    const email = normalizeEmail(req.body.email);
    const collegeId = clean(req.body.collegeId);
    if (!email || !password || !fullName || !collegeId || collegeId.includes("@") || collegeId.length > 100) {
      throw new AuthError(400, "Enter your name, email, valid college ID and password.");
    }

    const result = await withCollegeId(getClient, collegeId, null, async client => {
      const { data, error } = await createAuthClient().auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, phone: phone ?? "", college_id: collegeId, role: role ?? "Faculty" },
        },
      });
      if (error?.status === 429) throw new AuthError(429, "Email rate limit reached. Try again later.");
      // Supabase may return an obfuscated user for an existing address.
      const user = data?.user;
      if (error || !user?.id || user.identities?.length === 0) {
        throw new AuthError(400, "Unable to register. Check your details or try signing in.");
      }
      await client.query(
        "INSERT INTO profiles (id, email, full_name, phone, college_id, role, department, join_date) " +
        "VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())",
        [user.id, email, fullName, phone ?? "", collegeId, role ?? "Faculty", ""]
      );
      return { user, session: data.session };
    });
    return res.status(201).json(result);
  } catch (error) {
    return authFailure(res, error);
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const result = await login(req.body, query, supabaseAdmin.auth.admin, createAuthClient().auth);
    await recordActivity(query, result.user.id, "login");
    return res.json(result);
  } catch (error) {
    return authFailure(res, error);
  }
});

app.get("/api/profile", requireAuth, async (req, res) => {
  try {
    const user = req.user;
    
    // Fetch profile from PostgreSQL
    const result = await query(
      `SELECT full_name, email, phone, college_id, role, department, profile_image_url, join_date 
       FROM profiles WHERE id = $1`,
      [user.id]
    );

    const data = result.rows[0];

    if (!data) {
      // Return default profile from auth metadata if not found in DB
      return res.json({
        profile: {
          full_name: user.user_metadata?.full_name || "",
          email: user.email || "",
          phone: user.user_metadata?.phone || "",
          college_id: user.user_metadata?.college_id || "",
          role: user.user_metadata?.role || "",
          department: "",
          profile_image_url: user.user_metadata?.profile_image_url || "",
          join_date: user.created_at || "",
        },
        fallback: true,
      });
    }

    return res.json({
      profile: {
        full_name: data.full_name || user.user_metadata?.full_name || "",
        email: data.email || user.email || "",
        phone: data.phone || user.user_metadata?.phone || "",
        college_id: data.college_id || user.user_metadata?.college_id || "",
        role: data.role || user.user_metadata?.role || "",
        department: data.department || "",
        profile_image_url: data.profile_image_url || "",
        join_date: data.join_date || user.created_at || "",
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not load profile." });
  }
});

app.patch("/api/profile", requireAuth, receivePicture, async (req, res) => {
  try {
    const user = req.user;
    const { full_name, phone, college_id, role, department } = req.body;

    // Get existing profile to preserve join_date
    const existingResult = await query(
      `SELECT join_date, college_id, profile_image_url FROM profiles WHERE id = $1`,
      [user.id]
    );
    const existingProfile = existingResult.rows[0];
    const join_date = existingProfile?.join_date || new Date().toISOString();

    // Prepare update data
    const normalizedRole = role ? String(role).trim() : "";
    const profile = {
      id: user.id,
      email: normalizeEmail(user.email),
      full_name: full_name ?? user.user_metadata?.full_name ?? "",
      phone: phone ?? "",
      college_id: clean(college_id ?? existingProfile?.college_id),
      role:
        normalizedRole.toLowerCase() === "faculty"
          ? "Faculty"
          : normalizedRole,
      department: department ?? "",
      profile_image_url: existingProfile?.profile_image_url || "",
      join_date,
    };

    if (profile.college_id.includes("@") || profile.college_id.length > 100) {
      throw new AuthError(400, "Enter a valid college ID.");
    }
    await withCollegeId(getClient, profile.college_id, user.id, async client => {
      if (req.file) profile.profile_image_url = await savePicture(uploadsDir, req.file);
      await client.query(
        `INSERT INTO profiles (id, email, full_name, phone, college_id, role, department, profile_image_url, join_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
         email = $2, full_name = $3, phone = $4, college_id = $5, role = $6, department = $7, profile_image_url = $8, updated_at = NOW()`,
        [profile.id, profile.email, profile.full_name, profile.phone, profile.college_id, profile.role, profile.department, profile.profile_image_url, profile.join_date]
      );
    });

    await recordActivity(query, user.id, "profile");
    return res.json({ profile });
  } catch (error) {
    if (error instanceof AuthError) return authFailure(res, error);
    return res.status(500).json({ message: "Could not update profile." });
  }
});

app.get("/api/faculty", async (req, res) => {
  try {
    const result = await query(
      `SELECT id, full_name AS name, email, phone, role AS designation, department, college_id, profile_image_url, join_date
       FROM profiles
       WHERE lower(role) = 'faculty'
       ORDER BY full_name ASC`
    );

    return res.json({ faculty: result.rows ?? [] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not load faculty records." });
  }
});

app.get("/api/faculty/:id", async (req, res) => {
  try {
    const { id } = req.params;

    // Try to get the user from the authorization header
    const token = getBearerToken(req);
    let userId = null;

    if (token) {
      try {
        const { data } = await supabaseAdmin.auth.getUser(token);
        if (data?.user) {
          userId = data.user.id;
        }
      } catch (err) {
        console.warn("Token validation failed:", err.message);
      }
    }

    const result = await query(
      `SELECT id, full_name AS name, email, phone, role AS designation, department, college_id, profile_image_url, join_date
       FROM profiles
       WHERE id = $1 AND lower(role) = 'faculty'`,
      [id]
    );

    const data = result.rows[0];

    if (!data) {
      return res.status(404).json({ message: "Faculty member not found." });
    }

    return res.json({ faculty: data });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not load details." });
  }
});

registerInstitution(app,requireAuth,pool,rateLimit,verifier(supabaseAdmin));
registerResources(app, requireAuth, pool, rateLimit);
registerWorkspace(app, requireAuth, pool, rateLimit);
registerAssistant(app, requireAuth, pool);
registerDashboard(app, requireAuth, pool.query.bind(pool), rateLimit);

// ===== DOCUMENT ENDPOINTS =====

// GET all documents for the logged-in user
app.get("/api/documents", requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const result = await query(
      `SELECT id, title, description, document_type, file_path, external_link, file_type, is_link, tags, created_at, updated_at
       FROM documents 
       WHERE user_id = $1 AND (NOT $2::boolean OR (${recentWindow}))
       ORDER BY created_at DESC`,
      [user.id, req.query.recent === "7d"]
    );

    return res.json({ documents: result.rows ?? [] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not load documents." });
  }
});

// POST - Upload file or add link
app.post("/api/documents", requireAuth, upload.single("file"), async (req, res) => {
  try {
    const user = req.user;
    const { title, description, document_type, external_link, tags } = req.body;

    if (!title) {
      return res.status(400).json({ message: "Title is required." });
    }

    let file_path = null;
    let file_type = null;
    let size_bytes = null;
    let is_link = false;

    // If file is uploaded
    if (req.file) {
      file_path = `/uploads/${req.file.filename}`;
      file_type = req.file.mimetype;
      size_bytes = req.file.size;
    }

    // If link is provided
    if (external_link) {
      is_link = true;
    }

    const result = await query(
      `INSERT INTO documents (user_id, title, description, document_type, file_path, external_link, file_type, size_bytes, is_link, tags, content)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, title, description, document_type, file_path, external_link, file_type, size_bytes, is_link, tags, created_at`,
      [user.id, title, description || "", document_type || "note", file_path, external_link || null, file_type, size_bytes, is_link, tags || "", await indexPdf(req.file)]
    );

    await recordActivity(query, user.id, is_link ? "link" : "upload", result.rows[0].id);
    return res.status(201).json({ document: result.rows[0] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not upload document." });
  }
});

// GET single document
app.get("/api/documents/:id", requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const { id } = req.params;

    const result = await query(
      `SELECT id, title, description, document_type, file_path, external_link, file_type, size_bytes, is_link, tags, created_at, updated_at
       FROM documents 
       WHERE id = $1 AND user_id = $2`,
      [parseInt(id), user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Document not found." });
    }

    return res.json({ document: result.rows[0] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not load document." });
  }
});

// DELETE document
app.delete("/api/documents/:id", requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const { id } = req.params;

    const result = await query(
      `DELETE FROM documents 
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [parseInt(id), user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Document not found or unauthorized." });
    }

    await recordActivity(query, user.id, "delete");
    return res.json({ message: "Document deleted successfully." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Could not delete document." });
  }
});

// ===== END DOCUMENT ENDPOINTS =====

const server = app.listen(PORT, () => {
  console.log(`Nexora backend running on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Another process is listening on this port.`);
    process.exit(1);
  }
  throw err;
});
