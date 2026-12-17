import { pool } from './db.js';
import { z } from 'zod';
import { validateResumeContent } from './resume-validation.js';
import { isUuid } from './validation.js';

const schema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  template: z.string().trim().min(1).max(40).regex(/^[a-z0-9-]+$/i).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  content: z.record(z.string(), z.any())
});
const renameSchema = z.object({ title: z.string().trim().min(1).max(160) });

export async function listResumes(req, res) {
  try {
    const { rows } = await pool.query(
      'SELECT id,title,template,accent_color AS "accentColor",created_at AS "createdAt",updated_at AS "updatedAt" FROM resumes WHERE user_id=$1 ORDER BY updated_at DESC',
      [req.user.sub]
    );
    res.json({ resumes: rows });
  } catch (e) {
    console.error('List resumes error:', e.message);
    res.status(500).json({ message: 'Could not load your CVs.' });
  }
}

export async function getResume(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'CV not found.' });
  try {
    const { rows } = await pool.query(
      'SELECT id,title,template,accent_color AS "accentColor",content,created_at AS "createdAt",updated_at AS "updatedAt" FROM resumes WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'CV not found.' });
    res.json({ resume: rows[0] });
  } catch (e) {
    console.error('Get resume error:', e.message);
    res.status(500).json({ message: 'Could not load this CV.' });
  }
}

export async function saveResume(req, res) {
  if (req.params.id && !isUuid(req.params.id)) return res.status(404).json({ message: 'CV not found.' });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ message: 'Please check your CV details.', errors: p.error.flatten() });
  const d = p.data;
  if (req.params.id) {
    const validationErrors = validateResumeContent(d.content);
    if (validationErrors.length) return res.status(400).json({ message: 'Fix the resume validation errors before saving.', errors: validationErrors });
  }
  try {
    let out;
    if (req.params.id) {
      const r = await pool.query(
        'UPDATE resumes SET title=$1,template=$2,accent_color=$3,content=$4,updated_at=NOW() WHERE id=$5 AND user_id=$6 RETURNING id,title,template,accent_color AS "accentColor",content,updated_at AS "updatedAt"',
        [d.title || 'My CV', d.template || 'modern', d.accentColor || '#315dcc', JSON.stringify(d.content), req.params.id, req.user.sub]
      );
      if (!r.rows[0]) return res.status(404).json({ message: 'CV not found.' });
      out = r.rows[0];
    } else {
      const r = await pool.query(
        'INSERT INTO resumes(user_id,title,template,accent_color,content) VALUES($1,$2,$3,$4,$5) RETURNING id,title,template,accent_color AS "accentColor",content,updated_at AS "updatedAt"',
        [req.user.sub, d.title || 'My CV', d.template || 'modern', d.accentColor || '#315dcc', JSON.stringify(d.content)]
      );
      out = r.rows[0];
    }
    res.status(req.params.id ? 200 : 201).json({ resume: out });
  } catch (e) {
    console.error('Save resume error:', e.message);
    res.status(500).json({ message: 'Could not save your CV.' });
  }
}

export async function deleteResume(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'CV not found.' });
  try {
    const r = await pool.query('DELETE FROM resumes WHERE id=$1 AND user_id=$2', [req.params.id, req.user.sub]);
    if (!r.rowCount) return res.status(404).json({ message: 'CV not found.' });
    res.json({ message: 'CV deleted.' });
  } catch (e) {
    console.error('Delete resume error:', e.message);
    res.status(500).json({ message: 'Could not delete this CV.' });
  }
}

export async function renameResume(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'CV not found.' });
  const p = renameSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ message: 'Enter a CV title between 1 and 160 characters.' });
  try {
    const { rows } = await pool.query(
      'UPDATE resumes SET title=$1,updated_at=NOW() WHERE id=$2 AND user_id=$3 RETURNING id,title,template,accent_color AS "accentColor",created_at AS "createdAt",updated_at AS "updatedAt"',
      [p.data.title, req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'CV not found.' });
    res.json({ resume: rows[0] });
  } catch (e) {
    console.error('Rename resume error:', e.message);
    res.status(500).json({ message: 'Could not rename this CV.' });
  }
}

export async function duplicateResume(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'CV not found.' });
  try {
    const { rows } = await pool.query(
      "INSERT INTO resumes(user_id,title,template,accent_color,content) SELECT user_id,LEFT('Copy of ' || title,160),template,accent_color,content FROM resumes WHERE id=$1 AND user_id=$2 RETURNING id,title,template,accent_color AS \"accentColor\",created_at AS \"createdAt\",updated_at AS \"updatedAt\"",
      [req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'CV not found.' });
    res.status(201).json({ resume: rows[0] });
  } catch (e) {
    console.error('Duplicate resume error:', e.message);
    res.status(500).json({ message: 'Could not duplicate this CV.' });
  }
}
