import { z } from 'zod';
import { pool } from './db.js';
import { isUuid } from './validation.js';

const searchSchema = z.object({
  category: z.string().trim().max(60).optional().default(''),
  q: z.string().trim().max(120).optional().default('')
});
const projectSchema = z.object({
  templateId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160).optional(),
  content: z.record(z.string(), z.string().max(8000)).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  fontFamily: z.enum(['Arial', 'Georgia', 'Inter', 'Verdana']).optional(),
  layout: z.enum(['standard', 'compact', 'wide']).optional()
}).superRefine((project, context) => {
  const length = Object.values(project.content || {}).reduce((total, value) => total + value.length, 0);
  if (length > 40000) context.addIssue({ code: 'custom', message: 'Project content is too long.' });
});
const updateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.record(z.string(), z.string().max(8000)),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fontFamily: z.enum(['Arial', 'Georgia', 'Inter', 'Verdana']),
  layout: z.enum(['standard', 'compact', 'wide'])
}).superRefine((project, context) => {
  const length = Object.values(project.content).reduce((total, value) => total + value.length, 0);
  if (length > 40000) context.addIssue({ code: 'custom', message: 'Project content is too long.' });
});
const projectSelect = `SELECT p.id,p.template_id AS "templateId",p.category_slug AS "categorySlug",p.title,p.content,
  p.accent_color AS "accentColor",p.font_family AS "fontFamily",p.layout,p.created_at AS "createdAt",
  p.updated_at AS "updatedAt",t.name AS "templateName",t.description AS "templateDescription",
  t.editor_fields AS "editorFields",t.palette,t.layout_type AS "layoutType",c.name AS "categoryName",
  c.editor_type AS "editorType"
  FROM creation_projects p JOIN creation_templates t ON t.id=p.template_id
  JOIN creation_categories c ON c.slug=p.category_slug`;

export function validateProjectInput(input) {
  return projectSchema.safeParse(input);
}

export async function listTemplateCategories(_req, res) {
  try {
    const { rows } = await pool.query(
      'SELECT slug,name,description,editor_type AS "editorType" FROM creation_categories ORDER BY name'
    );
    res.json({ categories: rows });
  } catch (error) {
    console.error('Template category lookup error:', error);
    res.status(500).json({ message: 'Could not load template categories. Apply the creation studio database migration.' });
  }
}

export async function listTemplates(req, res) {
  const parsed = searchSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ message: 'Check the template search and category filters.' });
  try {
    const { rows } = await pool.query(
      `SELECT t.id,t.category_slug AS "categorySlug",c.name AS "categoryName",c.editor_type AS "editorType",
       t.name,t.description,t.featured,t.popular,t.editor_fields AS "editorFields",t.default_content AS "defaultContent",
       t.palette,t.layout_type AS "layoutType"
       FROM creation_templates t JOIN creation_categories c ON c.slug=t.category_slug
       WHERE ($1='' OR t.category_slug=$1)
       AND ($2='' OR (t.name || ' ' || t.description || ' ' || c.name) ILIKE '%' || $2 || '%')
       ORDER BY t.featured DESC,t.popular DESC,t.name`,
      [parsed.data.category, parsed.data.q]
    );
    res.json({ templates: rows });
  } catch (error) {
    console.error('Template discovery error:', error);
    res.status(500).json({ message: 'Could not load templates. Apply the creation studio database migration.' });
  }
}

export async function getTemplate(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT t.id,t.category_slug AS "categorySlug",c.name AS "categoryName",c.editor_type AS "editorType",
       t.name,t.description,t.featured,t.popular,t.editor_fields AS "editorFields",t.default_content AS "defaultContent",
       t.palette,t.layout_type AS "layoutType"
       FROM creation_templates t JOIN creation_categories c ON c.slug=t.category_slug WHERE t.id=$1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Template not found.' });
    res.json({ template: rows[0] });
  } catch (error) {
    console.error('Template lookup error:', error);
    res.status(500).json({ message: 'Could not load this template.' });
  }
}

export async function createProject(req, res) {
  const parsed = validateProjectInput(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Check the project title and content.' });
  try {
    const { rows: templates } = await pool.query(
      'SELECT id,category_slug AS "categorySlug",name,default_content AS "defaultContent",palette FROM creation_templates WHERE id=$1',
      [parsed.data.templateId]
    );
    const template = templates[0];
    if (!template) return res.status(404).json({ message: 'Template not found.' });
    const content = { ...template.defaultContent, ...(parsed.data.content || {}) };
    const accentColor = parsed.data.accentColor || template.palette.accent || '#4F46E5';
    const { rows } = await pool.query(
      `INSERT INTO creation_projects(user_id,template_id,category_slug,title,content,accent_color,font_family,layout)
       VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8) RETURNING id`,
      [req.user.sub, template.id, template.categorySlug, parsed.data.title || template.name, JSON.stringify(content), accentColor, parsed.data.fontFamily || 'Arial', parsed.data.layout || 'standard']
    );
    const project = await getOwnedProject(rows[0].id, req.user.sub);
    res.status(201).json({ project });
  } catch (error) {
    console.error('Project creation error:', error);
    res.status(500).json({ message: 'Could not create this project.' });
  }
}

async function getOwnedProject(id, userId) {
  const { rows } = await pool.query(`${projectSelect} WHERE p.id=$1 AND p.user_id=$2`, [id, userId]);
  return rows[0];
}

export async function listProjects(req, res) {
  try {
    const { rows } = await pool.query(
      `${projectSelect} WHERE p.user_id=$1 ORDER BY p.updated_at DESC LIMIT 100`,
      [req.user.sub]
    );
    res.json({ projects: rows });
  } catch (error) {
    console.error('Project listing error:', error);
    res.status(500).json({ message: 'Could not load your projects.' });
  }
}

export async function getProject(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Project not found.' });
  try {
    const project = await getOwnedProject(req.params.id, req.user.sub);
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    res.json({ project });
  } catch (error) {
    console.error('Project lookup error:', error);
    res.status(500).json({ message: 'Could not load this project.' });
  }
}

export async function updateProject(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Project not found.' });
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Check the project title and content.' });
  try {
    const { rows } = await pool.query(
      `UPDATE creation_projects SET title=$1,content=$2::jsonb,accent_color=$3,font_family=$4,layout=$5,updated_at=NOW()
       WHERE id=$6 AND user_id=$7 RETURNING id`,
      [parsed.data.title, JSON.stringify(parsed.data.content), parsed.data.accentColor, parsed.data.fontFamily, parsed.data.layout, req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Project not found.' });
    res.json({ project: await getOwnedProject(rows[0].id, req.user.sub) });
  } catch (error) {
    console.error('Project update error:', error);
    res.status(500).json({ message: 'Could not save this project.' });
  }
}

export async function duplicateProject(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Project not found.' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO creation_projects(user_id,template_id,category_slug,title,content,accent_color,font_family,layout)
       SELECT user_id,template_id,category_slug,LEFT('Copy of ' || title,160),content,accent_color,font_family,layout
       FROM creation_projects WHERE id=$1 AND user_id=$2 RETURNING id`,
      [req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Project not found.' });
    res.status(201).json({ project: await getOwnedProject(rows[0].id, req.user.sub) });
  } catch (error) {
    console.error('Project duplication error:', error);
    res.status(500).json({ message: 'Could not duplicate this project.' });
  }
}

export async function deleteProject(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Project not found.' });
  try {
    const { rowCount } = await pool.query('DELETE FROM creation_projects WHERE id=$1 AND user_id=$2', [req.params.id, req.user.sub]);
    if (!rowCount) return res.status(404).json({ message: 'Project not found.' });
    res.json({ message: 'Project deleted.' });
  } catch (error) {
    console.error('Project deletion error:', error);
    res.status(500).json({ message: 'Could not delete this project.' });
  }
}
