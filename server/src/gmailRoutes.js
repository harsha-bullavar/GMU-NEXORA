import express from 'express';
import { google } from 'googleapis';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { query } from './postgresClient.js';
import { supabaseAdmin } from './supabaseClient.js';
import pdfParse from 'pdf-parse';
import XLSX from 'xlsx';
import Tesseract from 'tesseract.js';

dotenv.config();

const router = express.Router();

const uploadsDir = path.join(new URL('.', import.meta.url).pathname, '../uploads');

const oauth2ClientFromEnv = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT || `${process.env.SERVER_BASE_URL || 'http://localhost:4000'}/api/gmail/callback`;

  if (!clientId || !clientSecret) {
    throw new Error('Missing Google OAuth credentials. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env');
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
};

const getBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  const [type, token] = authHeader.split(' ');
  return type === 'Bearer' ? token : null;
};

const requireAuth = async (req, res, next) => {
  try {
    const token = getBearerToken(req);
    if (!token) return res.status(401).json({ message: 'Missing auth token' });
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ message: 'Invalid token' });
    req.user = data.user;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Auth error' });
  }
};

router.get('/auth-url', requireAuth, async (req, res) => {
  try {
    const oauth2Client = oauth2ClientFromEnv();
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/gmail.readonly',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
      ],
      prompt: 'consent',
    });
    return res.json({ authUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not create auth url' });
  }
});

router.get('/callback', async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).send('Missing code');
    const oauth2Client = oauth2ClientFromEnv();
    const { tokens } = await oauth2Client.getToken(String(code));

    // Redirect back to frontend and include tokens in URL fragment (frontend will post them to /api/gmail/save-tokens)
    const frontendBase = process.env.FRONTEND_BASE_URL || 'http://localhost:5173';
    const encoded = Buffer.from(JSON.stringify(tokens)).toString('base64');
    const redirectTo = `${frontendBase}/nexora-mails/ex-faculty#gmail_tokens=${encoded}`;
    return res.redirect(302, redirectTo);
  } catch (err) {
    console.error(err);
    return res.status(500).send('OAuth callback failed');
  }
});

// Save tokens for user
router.post('/save-tokens', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const { tokens } = req.body;
    if (!tokens) return res.status(400).json({ message: 'Missing tokens' });

    await query(
      `INSERT INTO gmail_accounts (user_id, access_token, refresh_token, scope, token_type, expiry_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE SET access_token = $2, refresh_token = $3, scope = $4, token_type = $5, expiry_date = $6, updated_at = NOW()`,
      [user.id, tokens.access_token || null, tokens.refresh_token || null, tokens.scope || null, tokens.token_type || null, tokens.expiry_date || null]
    );

    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not save tokens' });
  }
});

// check status
router.get('/status', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const result = await query(`SELECT refresh_token IS NOT NULL AS connected FROM gmail_accounts WHERE user_id = $1`, [user.id]);
    const connected = result.rows[0] ? result.rows[0].connected : false;
    return res.json({ authorized: !!connected });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Status check failed' });
  }
});

async function ensureOAuthClientForUser(userId) {
  const row = (await query(`SELECT * FROM gmail_accounts WHERE user_id = $1`, [userId])).rows[0];
  if (!row) return null;
  const oauth2Client = oauth2ClientFromEnv();
  oauth2Client.setCredentials({
    access_token: row.access_token,
    refresh_token: row.refresh_token,
    scope: row.scope,
    token_type: row.token_type,
    expiry_date: row.expiry_date,
  });
  // Attach token event handler to persist refreshed tokens
  oauth2Client.on && oauth2Client.on('tokens', async (tokens) => {
    try {
      await query(`UPDATE gmail_accounts SET access_token = $1, refresh_token = COALESCE($2, refresh_token), expiry_date = $3, updated_at = NOW() WHERE user_id = $4`, [tokens.access_token || null, tokens.refresh_token || null, tokens.expiry_date || null, userId]);
    } catch (e) {
      console.warn('Could not persist refreshed tokens', e.message);
    }
  });
  return oauth2Client;
}

// List messages that involve faculty (sender or recipient)
router.get('/messages', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const oauth2Client = await ensureOAuthClientForUser(user.id);
    if (!oauth2Client) return res.status(404).json({ message: 'Gmail not connected' });

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    // Fetch faculty emails from profiles
    const profs = await query(`SELECT email FROM profiles WHERE email IS NOT NULL AND email <> ''`);
    const emails = profs.rows.map((r) => r.email).filter(Boolean).slice(0, 50);

    if (emails.length === 0) return res.json({ messages: [] });

    // Build query: from:email1 OR to:email1 OR from:email2 ...
    const qParts = [];
    for (const e of emails) {
      qParts.push(`from:${e}`);
      qParts.push(`to:${e}`);
    }
    const q = qParts.join(' OR ');

    let msgs = [];
    try {
      const listRes = await gmail.users.messages.list({ userId: 'me', q, maxResults: 200 });
      msgs = listRes.data.messages || [];
    } catch (listErr) {
      console.warn('Faculty query failed, falling back to recent messages', listErr.message || listErr);
      // Fallback: fetch recent messages for the user
      const listRes = await gmail.users.messages.list({ userId: 'me', maxResults: 50 });
      msgs = listRes.data.messages || [];
    }

    // Map to simple objects
    const simple = await Promise.all(msgs.map(async (m) => {
      const d = await gmail.users.messages.get({ userId: 'me', id: m.id, format: 'metadata', metadataHeaders: ['From','To','Subject','Date'] });
      const headers = d.data.payload?.headers || [];
      const h = Object.fromEntries(headers.map(h=>[h.name,h.value]));
      return {
        id: m.id,
        threadId: d.data.threadId,
        from: h['From'] || '',
        to: h['To'] ? h['To'].split(',').map(s=>s.trim()) : [],
        subject: h['Subject'] || '',
        snippet: d.data.snippet || '',
        internalDate: d.data.internalDate || '',
      };
    }));

    return res.json({ messages: simple });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not list messages' });
  }
});

// Get full message with attachments
router.get('/messages/:id', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const messageId = req.params.id;
    const oauth2Client = await ensureOAuthClientForUser(user.id);
    if (!oauth2Client) return res.status(404).json({ message: 'Gmail not connected' });
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    const d = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
    const payload = d.data.payload;
    const headers = payload.headers || [];
    const h = Object.fromEntries(headers.map(h=>[h.name,h.value]));

    // Extract text and HTML from message payload
    function getBodyParts(part) {
      let text = '';
      let html = '';

      function walk(current) {
        if (!current) return;
        const mime = String(current.mimeType || '').toLowerCase();
        if (current.body && current.body.data) {
          const decoded = Buffer.from(current.body.data, 'base64').toString('utf8');
          if (mime === 'text/plain') {
            text += decoded + '\n';
          } else if (mime === 'text/html') {
            html += decoded + '\n';
          } else if (!mime || mime === 'message/rfc822') {
            text += decoded + '\n';
          }
        }
        if (current.parts) {
          for (const part of current.parts) {
            walk(part);
          }
        }
      }

      walk(part);
      if (!text && !html && part?.body?.data) {
        const decoded = Buffer.from(part.body.data, 'base64').toString('utf8');
        text = decoded;
      }
      return { text: text.trim(), html: html.trim() };
    }
    const { text: bodyText, html: rawBodyHtml } = getBodyParts(payload);
    const bodyHtml = rawBodyHtml
      ? rawBodyHtml
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      : '';
    const body = bodyText || bodyHtml || '';

    // Find attachments
    const attachments = [];
    async function collectParts(parts) {
      if (!parts) return;
      for (const p of parts) {
        if (p.filename && p.filename.length) {
          const attachId = p.body?.attachmentId || null;
          const attachmentKey = attachId || `inline:${p.filename}`;
          if (attachmentKey) {
            attachments.push({
              id: attachmentKey,
              filename: p.filename,
              mimeType: p.mimeType,
              size: p.body?.size || 0,
            });
          }
        }
        if (p.parts) await collectParts(p.parts);
      }
    }
    await collectParts([payload]);

    // Persist email and thread
    await query(`INSERT INTO gmail_threads (thread_id, snippet, subject, participants, thread_count) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (thread_id) DO UPDATE SET snippet = $2, subject = $3, updated_at = NOW()`, [d.data.threadId, d.data.snippet || '', h['Subject'] || '', [h['From'], ...(h['To']?h['To'].split(','):[])], 1]);

    await query(`INSERT INTO gmail_emails (id, thread_id, user_id, gmail_payload, from_address, to_addresses, subject, snippet, body, internal_date, raw_size) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) DO UPDATE SET body = $9`, [d.data.id, d.data.threadId, user.id, d.data, h['From'] || '', h['To'] ? h['To'].split(',') : [], h['Subject'] || '', d.data.snippet || '', body, d.data.internalDate || null, d.data.sizeEstimate || null]);

    // Fetch thread history
    let threadMessages = [];
    try {
      const threadRes = await gmail.users.threads.get({ userId: 'me', id: d.data.threadId, format: 'full' });
      const tmsgs = threadRes.data.messages || [];
      threadMessages = await Promise.all(tmsgs.map(async (tm) => {
        const thPayload = tm.payload || {};
        const thHeaders = thPayload.headers || [];
        const thH = Object.fromEntries(thHeaders.map(h=>[h.name,h.value]));
        // extract text body
        function getBody(part) {
          if (!part) return '';
          if (part.body && part.body.data) return Buffer.from(part.body.data, 'base64').toString('utf8');
          if (part.parts && part.parts.length) return part.parts.map(getBody).join('\n');
          return '';
        }
        const thBody = getBody(thPayload);
        // attachments metadata
        const thAttachments = [];
        async function collectParts(parts) {
          if (!parts) return;
          for (const p of parts) {
            if (p.filename && p.filename.length) {
              thAttachments.push({ id: p.body?.attachmentId, filename: p.filename, mimeType: p.mimeType, size: p.body?.size || 0 });
            }
            if (p.parts) await collectParts(p.parts);
          }
        }
        await collectParts(thPayload.parts || []);

        // Load attachments and extracted texts from DB for this message
        const attachmentsRows = (await query(`SELECT id, filename, mime_type, size_bytes, file_path FROM gmail_attachments WHERE gmail_message_id = $1`, [tm.id])).rows;
        const extractedRows = (await query(`SELECT id, text_content FROM extracted_texts WHERE gmail_message_id = $1`, [tm.id])).rows;
        const chartsRows = (await query(`SELECT id, title, chart_type, data FROM charts WHERE gmail_message_id = $1`, [tm.id])).rows;

        return {
          id: tm.id,
          threadId: tm.threadId,
          from: thH['From'] || '',
          to: thH['To'] || '',
          subject: thH['Subject'] || '',
          snippet: tm.snippet || '',
          body: thBody,
          attachments: thAttachments,
          persistedAttachments: attachmentsRows,
          extracted_texts: extractedRows,
          charts: chartsRows,
        };
      }));
    } catch (e) {
      console.warn('Could not fetch thread history', e.message);
    }

    // Fetch persisted attachments and extracted texts for this main message
    const persistedAttachments = (await query(`SELECT id, filename, mime_type, size_bytes, file_path FROM gmail_attachments WHERE gmail_message_id = $1`, [d.data.id])).rows;
    const persistedExtracted = (await query(`SELECT id, text_content FROM extracted_texts WHERE gmail_message_id = $1`, [d.data.id])).rows;
    const persistedCharts = (await query(`SELECT id, title, chart_type, data FROM charts WHERE gmail_message_id = $1`, [d.data.id])).rows;

    // Return message with attachment metadata and thread
    return res.json({ message: { id: d.data.id, threadId: d.data.threadId, from: h['From'] || '', to: h['To'] || '', subject: h['Subject'] || '', snippet: d.data.snippet || '', body, bodyText, bodyHtml, attachments, persistedAttachments, persistedExtracted, persistedCharts, thread: threadMessages } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not fetch message' });
  }
});

// Download attachment (also store file and run extraction)
router.get('/attachments/:messageId/:attachmentId', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const { messageId, attachmentId } = req.params;
    const oauth2Client = await ensureOAuthClientForUser(user.id);
    if (!oauth2Client) return res.status(404).json({ message: 'Gmail not connected' });
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

    // First get the message to find filename and mime
    const msg = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
    const payloadParts = msg.data.payload.parts || [];

    // Strategy 1: Search by exact attachmentId
    function findPartByAttachmentId(parts, targetId) {
      for (const p of parts) {
        if (p.body?.attachmentId === targetId) {
          console.log(`✓ Found attachment by ID: ${targetId}, filename: ${p.filename}`);
          return p;
        }
        if (p.parts) {
          const found = findPartByAttachmentId(p.parts, targetId);
          if (found) return found;
        }
      }
      return null;
    }

    let part = findPartByAttachmentId(payloadParts, attachmentId);

    // Strategy 2: Check top-level payload
    if (!part && msg.data.payload?.filename && msg.data.payload.body?.attachmentId === attachmentId) {
      console.log(`✓ Found at top-level payload: ${attachmentId}`);
      part = msg.data.payload;
    }

    // Strategy 3: Inline attachment by filename (for inline:filename format)
    if (!part && attachmentId?.startsWith('inline:')) {
      const filename = attachmentId.replace(/^inline:/, '');
      console.log(`Searching for inline attachment: ${filename}`);
      function findInlinePart(parts) {
        for (const p of parts) {
          if (p.filename === filename && (p.body?.data || p.body?.attachmentId)) {
            console.log(`✓ Found inline by filename: ${filename}`);
            return p;
          }
          if (p.parts) {
            const found = findInlinePart(p.parts);
            if (found) return found;
          }
        }
        return null;
      }
      part = findInlinePart(payloadParts) || (msg.data.payload?.filename === filename ? msg.data.payload : null);
    }

    // Strategy 4: Search all parts for any with data/attachmentId (fallback)
    if (!part) {
      console.log(`Fallback search for parts with filename or attachment data...`);
      function findAnyAttachment(parts) {
        for (const p of parts) {
          if (p.filename && (p.body?.data || p.body?.attachmentId)) {
            console.log(`✓ Found via fallback: ${p.filename}`);
            return p;
          }
          if (p.parts) {
            const found = findAnyAttachment(p.parts);
            if (found) return found;
          }
        }
        return null;
      }
      part = findAnyAttachment(payloadParts);
    }

    if (!part) {
      console.error(`Attachment not found. Requested ID: ${attachmentId}, Message ID: ${messageId}`);
      console.error(`Available payload structure:`, JSON.stringify({ parts: payloadParts?.length, topLevel: !!msg.data.payload?.filename }, null, 2));
      return res.status(404).json({ message: 'Attachment part not found. Try opening the message again.' });
    }

    let buffer;
    try {
      if (part.body?.attachmentId && !attachmentId?.startsWith('inline:')) {
        // Use Gmail API to get attachment
        console.log(`Fetching attachment via Gmail API: ${part.body.attachmentId}`);
        const att = await gmail.users.messages.attachments.get({ userId: 'me', messageId, id: part.body.attachmentId });
        const data = att.data.data;
        buffer = Buffer.from(data, 'base64');
      } else if (part.body?.data) {
        // Direct base64 in payload
        console.log(`Using direct base64 data from payload`);
        buffer = Buffer.from(part.body.data, 'base64');
      } else {
        return res.status(404).json({ message: 'Attachment data not available in payload' });
      }
    } catch (fetchErr) {
      console.error('Error fetching attachment:', fetchErr.message);
      return res.status(500).json({ message: `Could not fetch attachment: ${fetchErr.message}` });
    }

    // Save file
    const filename = part.filename || `attachment-${Date.now()}`;
    const outPath = path.join(uploadsDir, `${Date.now()}-${filename}`);
    fs.writeFileSync(outPath, buffer);
    const relativePath = `/uploads/${path.basename(outPath)}`;

    // Persist attachment
    const insertRes = await query(`INSERT INTO gmail_attachments (gmail_message_id, filename, mime_type, size_bytes, file_path) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [messageId, filename, part.mimeType || 'application/octet-stream', buffer.length, relativePath]);
    const attachmentRowId = insertRes.rows[0].id;

    // Attempt to extract text depending on mime
    const lower = (part.mimeType || '').toLowerCase();
    let extracted = '';
    if (lower.includes('pdf')) {
      try {
        const parsed = await pdfParse(buffer);
        extracted = parsed.text || '';
      } catch (e) {
        console.warn('PDF parse failed', e.message);
      }
    } else if (lower.includes('sheet') || filename.toLowerCase().endsWith('.xlsx') || filename.toLowerCase().endsWith('.xls')) {
      try {
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        const sheets = workbook.SheetNames || [];
        const dataOut = {};
        for (const s of sheets) {
          const sheet = workbook.Sheets[s];
          dataOut[s] = XLSX.utils.sheet_to_json(sheet, { defval: null });
        }
        // Save chart data as chart row with raw data
        await query(`INSERT INTO charts (gmail_message_id, title, chart_type, data) VALUES ($1,$2,$3,$4)`, [messageId, filename, 'table', dataOut]);
        extracted = JSON.stringify(dataOut);
      } catch (e) {
        console.warn('XLSX parse failed', e.message);
      }
    } else if (lower.startsWith('image/') || filename.match(/\.(jpg|jpeg|png|gif)$/i)) {
      try {
        const { data: { text } } = await Tesseract.recognize(buffer, 'eng');
        extracted = text || '';
      } catch (e) {
        console.warn('OCR failed', e.message);
      }
    }

    if (extracted && extracted.length) {
      await query(`INSERT INTO extracted_texts (gmail_attachment_id, gmail_message_id, text_content) VALUES ($1,$2,$3)`, [attachmentRowId, messageId, extracted]);
    }

    // Send file back for download
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', part.mimeType || 'application/octet-stream');
    return res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Could not fetch attachment' });
  }
});

export default router;
