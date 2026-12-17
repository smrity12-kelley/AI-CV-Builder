import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Copy, Download, FileDown, LoaderCircle, Palette, Printer, Save, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import CreationPreview from './CreationPreview';
import './CreationStudio.css';

const escapeHtml = value => String(value || '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const safeColor = (value, fallback) => /^#[0-9a-fA-F]{3,8}$/.test(String(value || '').trim()) ? String(value).trim() : fallback;

function wrapText(context, text, maxWidth) {
  const output = [];
  String(text || '').split('\n').forEach(paragraph => {
    if (!paragraph) {
      output.push('');
      return;
    }
    let line = '';
    paragraph.split(/\s+/).forEach(word => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        output.push(line);
        line = word;
      } else line = candidate;
    });
    if (line) output.push(line);
  });
  return output;
}

function downloadImage(project, type) {
  const canvas = document.createElement('canvas');
  const presentation = project.layoutType === 'presentation' || project.layoutType === 'slide' || project.layoutType === 'thumbnail' || project.layoutType === 'banner';
  canvas.width = presentation ? 1600 : 1200;
  canvas.height = project.layoutType === 'story' ? 1600 : presentation ? 900 : 1200;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image export is not supported by this browser.');
  const background = project.content.background || project.palette?.background || '#FFFFFF';
  const foreground = project.palette?.foreground || '#111827';
  const accent = project.accentColor || project.palette?.accent || '#2563eb';
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const margin = canvas.width * .1;
  context.fillStyle = accent;
  context.fillRect(margin, margin * .74, 95, 10);
  context.fillStyle = foreground;
  context.font = `700 ${Math.round(canvas.width * .055)}px ${project.fontFamily || 'Arial'}`;
  const titleLines = wrapText(context, project.content.title || project.title, canvas.width - margin * 2);
  let y = canvas.height * .31;
  titleLines.slice(0, 3).forEach(line => {
    context.fillText(line, margin, y);
    y += canvas.height * .075;
  });
  context.fillStyle = accent;
  context.font = `500 ${Math.round(canvas.width * .028)}px ${project.fontFamily || 'Arial'}`;
  wrapText(context, project.content.subtitle || '', canvas.width - margin * 2).slice(0, 2).forEach(line => {
    context.fillText(line, margin, y);
    y += canvas.height * .045;
  });
  context.fillStyle = foreground;
  context.globalAlpha = .78;
  context.font = `400 ${Math.round(canvas.width * .022)}px ${project.fontFamily || 'Arial'}`;
  const bodyLines = wrapText(context, project.content.body || '', canvas.width - margin * 2);
  bodyLines.slice(0, project.layoutType === 'certificate' ? 5 : 12).forEach(line => {
    y += line ? canvas.height * .04 : canvas.height * .018;
    context.fillText(line, margin, y);
  });
  context.globalAlpha = 1;
  if (project.content.footer) {
    context.fillStyle = accent;
    context.font = `600 ${Math.round(canvas.width * .018)}px ${project.fontFamily || 'Arial'}`;
    context.fillText(wrapText(context, project.content.footer, canvas.width - margin * 2)[0] || '', margin, canvas.height - margin * .72);
  }
  const mime = type === 'jpeg' ? 'image/jpeg' : 'image/png';
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(project.title || 'creation').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.${type}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }, mime, .94);
}

function printProject(project) {
  const popup = window.open('', '_blank');
  if (!popup) throw new Error('Allow pop-ups to print or save this project as a PDF.');
  const content = project.content || {};
  const accent = safeColor(project.accentColor, '#2563eb');
  const fg = safeColor(project.palette?.foreground, '#0f172a');
  const bg = safeColor(project.palette?.background, '#ffffff');
  popup.document.write(`<!doctype html><html><head><title>${escapeHtml(project.title)}</title><style>
    @page{margin:22mm}*{box-sizing:border-box}body{font-family:${JSON.stringify(project.fontFamily || 'Arial')},sans-serif;color:${fg};background:#fff;margin:0}
    main{max-width:760px;margin:6vh auto;padding:52px;border-top:8px solid ${accent};background:${bg}}
    small{color:${accent};text-transform:uppercase;letter-spacing:.12em;font-size:10px;font-weight:bold}
    h1{font-size:34px;line-height:1.15;margin:36px 0 12px}h2{font-size:18px;color:${accent};font-weight:500}
    p{font-size:13px;line-height:1.8;white-space:pre-wrap}footer{margin-top:42px;padding-top:18px;border-top:1px solid #e2e8f0;color:${accent};font-size:12px}
    @media print{main{margin:0 auto;padding:0;border-top-width:5px}}
  </style></head><body><main><small>${escapeHtml(project.categoryName || 'Creation Studio')}</small><h1>${escapeHtml(content.title || project.title)}</h1><h2>${escapeHtml(content.subtitle)}</h2><p>${escapeHtml(content.body)}</p><footer>${escapeHtml(content.footer)}</footer></main><script>window.onload=()=>window.print();</script></body></html>`);
  popup.document.close();
}

export default function StudioEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setLoading(true);
    api(`/projects/${id}`).then(({ project: saved }) => setProject(saved)).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [id]);

  const isGraphic = useMemo(() => ['graphic', 'presentation'].includes(project?.editorType) || ['square', 'banner', 'thumbnail', 'poster', 'slide', 'certificate', 'portfolio'].includes(project?.layoutType), [project]);
  function update(key, value) {
    setProject(current => ({ ...current, [key]: value }));
  }
  function updateContent(key, value) {
    setProject(current => ({ ...current, content: { ...current.content, [key]: value } }));
  }

  async function save() {
    if (!project?.title?.trim()) return setError('Enter a project name before saving.');
    setBusy('save');
    setError('');
    setNotice('');
    try {
      const { project: saved } = await api(`/projects/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: project.title,
          content: project.content,
          accentColor: project.accentColor,
          fontFamily: project.fontFamily,
          layout: project.layout
        })
      });
      setProject(saved);
      setNotice('Saved to your projects.');
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  async function duplicate() {
    setBusy('duplicate');
    setError('');
    try {
      const { project: copy } = await api(`/projects/${id}/duplicate`, { method: 'POST' });
      navigate(`/studio/${copy.id}`);
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  async function remove() {
    if (!window.confirm(`Delete "${project.title}"? This cannot be undone.`)) return;
    setBusy('delete');
    setError('');
    try {
      await api(`/projects/${id}`, { method: 'DELETE' });
      navigate('/');
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  function exportProject(type) {
    try {
      if (type === 'png' || type === 'jpeg') downloadImage(project, type);
      else printProject(project);
    } catch (e) { setError(e.message); }
  }

  if (loading) return <div className="studio-page-loading"><LoaderCircle className="spin"/> Opening your project…</div>;
  if (!project) return <div className="studio-page-loading">{error || 'Project unavailable.'}</div>;

  return <div className="creation-editor-page">
    <header className="creation-editor-header"><button className="studio-back-button" onClick={() => navigate('/')}><ArrowLeft size={16}/> My projects</button><div className="creation-editor-title"><span>{project.categoryName}</span><input aria-label="Project name" maxLength="160" value={project.title} onChange={event => update('title', event.target.value)}/></div><div className="creation-editor-actions"><button className="studio-secondary-button" onClick={duplicate} disabled={busy !== ''}><Copy size={15}/> Duplicate</button><button className="studio-secondary-button" onClick={remove} disabled={busy !== ''}><Trash2 size={15}/> Delete</button><button className="studio-primary-button" onClick={save} disabled={busy !== ''}>{busy === 'save' ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} Save</button></div></header>
    {error && <div className="alert error" role="alert">{error}</div>}
    {notice && <div className="alert success" role="status">{notice}</div>}
    <div className="creation-editor-layout">
      <section className="creation-editor-controls">
        <div className="studio-editor-section-head"><div className="studio-design-icon"><Palette size={17}/></div><div><h2>Design your {project.categoryName?.toLowerCase()}</h2><p>Edit the text, then personalize the visual style.</p></div></div>
        <label className="studio-field"><span>Project title</span><input maxLength="160" value={project.title} onChange={event => update('title', event.target.value)}/></label>
        {(project.editorFields || []).map(field => <label className="studio-field" key={field.key}><span>{field.label}</span>{field.type === 'textarea' ? <textarea maxLength="8000" rows={field.key === 'body' ? 9 : 4} value={(project.content || {})[field.key] || ''} onChange={event => updateContent(field.key, event.target.value)} placeholder={`Write your ${field.label.toLowerCase()}…`}/> : <input maxLength="8000" value={(project.content || {})[field.key] || ''} onChange={event => updateContent(field.key, event.target.value)} placeholder={`Enter ${field.label.toLowerCase()}`}/>}</label>)}
        <div className="studio-design-controls"><label className="studio-field"><span>Accent colour</span><div className="studio-color-input"><input type="color" value={project.accentColor} onChange={event => update('accentColor', event.target.value)}/><code>{project.accentColor}</code></div></label><label className="studio-field"><span>Font</span><select value={project.fontFamily} onChange={event => update('fontFamily', event.target.value)}>{['Arial', 'Georgia', 'Inter', 'Verdana'].map(font => <option key={font}>{font}</option>)}</select></label><label className="studio-field"><span>Layout</span><select value={project.layout} onChange={event => update('layout', event.target.value)}><option value="standard">Standard</option><option value="compact">Compact</option><option value="wide">Wide</option></select></label></div>
        <div className="studio-export-panel"><h3>Export</h3><p>Keep a copy of this project in a format that works for you.</p>{isGraphic ? <div className="studio-export-buttons"><button className="studio-secondary-button" onClick={() => exportProject('png')}><Download size={14}/> PNG</button><button className="studio-secondary-button" onClick={() => exportProject('jpeg')}><Download size={14}/> JPEG</button><button className="studio-secondary-button" onClick={() => exportProject('pdf')}><FileDown size={14}/> Print / PDF</button></div> : <button className="studio-secondary-button" onClick={() => exportProject('pdf')}><Printer size={14}/> Print / Save as PDF</button>}</div>
      </section>
      <section className="creation-preview-stage"><div className="studio-preview-toolbar"><div><strong>Live preview</strong><small>Changes appear immediately</small></div><span className="studio-live-dot">LIVE</span></div><div className="creation-preview-frame"><CreationPreview template={project} content={project.content} accentColor={project.accentColor} fontFamily={project.fontFamily} layout={project.layout}/></div></section>
    </div>
  </div>;
}
