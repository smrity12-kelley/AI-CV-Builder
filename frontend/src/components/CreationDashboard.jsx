import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Briefcase, Check, FilePlus, FileText, LayoutTemplate, LoaderCircle, Palette, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { blankCV, templates as resumeTemplates } from '../data';
import CreationPreview from './CreationPreview';
import TemplateArtwork from './TemplateArtwork';
import './CreationStudio.css';

const categoryIcons = {
  resume: FileText, 'cover-letter': FileText, 'social-media': Sparkles, instagram: Palette, linkedin: Briefcase,
  youtube: LayoutTemplate, marketing: Palette, presentations: LayoutTemplate, business: FileText, hr: Briefcase,
  'job-description': FileText, 'interview-documents': Briefcase, 'graphic-design': Palette, certificates: Check, portfolio: Sparkles
};

function resumeMarketplaceTemplates(categories) {
  const resumeCategory = categories.find(item => item.slug === 'resume');
  return resumeTemplates.map(item => ({
    id: `resume-${item.id}`,
    name: item.name,
    description: item.tag,
    categorySlug: 'resume',
    categoryName: resumeCategory?.name || 'Resume and CV',
    editorType: 'resume',
    layoutType: 'document',
    featured: ['modern', 'fresher', 'software'].includes(item.id),
    popular: ['modern', 'ats', 'software'].includes(item.id),
    palette: { background: '#FFFFFF', accent: '#2563eb', foreground: '#0f172a' },
    resumeTemplate: item.id
  }));
}

function TemplateCard({ template, onUse, onPreview }) {
  return <article className="studio-template-card">
    <button className="studio-template-thumb" type="button" onClick={() => onPreview(template)} aria-label={`Preview ${template.name}`}>
      <TemplateArtwork template={template}/>
      <span className="studio-preview-hint">Preview</span>
    </button>
    <div className="studio-template-body"><div><span className="studio-template-category">{template.categoryName}</span><h3>{template.name}</h3><p>{template.description}</p></div><button className="studio-use-button" type="button" onClick={() => onUse(template)}>Use template <ArrowRight size={14}/></button></div>
  </article>;
}

export default function CreationDashboard({ user }) {
  const nav = useNavigate();
  const [categories, setCategories] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [resumes, setResumes] = useState([]);
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('');
  const [preview, setPreview] = useState(null);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const searchInputRef = useRef(null);

  async function loadDashboard() {
    const [categoryData, templateData, resumeData, projectData] = await Promise.all([
      api('/templates/categories'), api('/templates'), api('/resumes'), api('/projects')
    ]);
    setCategories(categoryData.categories);
    setTemplates([...templateData.templates.filter(item => item.categorySlug !== 'resume'), ...resumeMarketplaceTemplates(categoryData.categories)]);
    setResumes(resumeData.resumes);
    setProjects(projectData.projects);
  }

  useEffect(() => {
    loadDashboard().catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        setPreview(null);
        setScratchOpen(false);
        return;
      }
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const tag = document.activeElement?.tagName;
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !document.activeElement?.isContentEditable) {
          event.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filtered = useMemo(() => templates.filter(template =>
    (!activeCategory || template.categorySlug === activeCategory) &&
    (!search || `${template.name} ${template.description} ${template.categoryName}`.toLowerCase().includes(search.toLowerCase()))
  ), [templates, search, activeCategory]);
  const featured = filtered.filter(template => template.featured).slice(0, 6);
  const recommended = filtered.filter(template => !template.featured).slice(0, 6);

  async function useTemplate(template) {
    setError('');
    setBusy(template.id);
    try {
      if (template.editorType === 'resume') {
        const { resume } = await api('/resumes', { method: 'POST', body: JSON.stringify({ title: `${template.name} CV`, template: template.resumeTemplate, accentColor: '#2563eb', content: blankCV }) });
        nav(`/editor/${resume.id}`);
      } else {
        const { project } = await api('/projects', { method: 'POST', body: JSON.stringify({ templateId: template.id }) });
        nav(`/studio/${project.id}`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function createFromScratch() {
    setScratchOpen(true);
  }

  async function createScratchForCategory(category) {
    if (category.slug === 'resume') {
      const template = resumeMarketplaceTemplates(categories).find(item => item.resumeTemplate === 'modern');
      if (template) {
        setScratchOpen(false);
        await useTemplate(template);
      }
      return;
    }
    const template = templates.find(item => item.categorySlug === category.slug);
    if (!template) return setError('There is no starter design available for this category yet.');
    setBusy(template.id);
    setError('');
    try {
      const content = Object.fromEntries((template.editorFields || []).map(field => [field.key, '']));
      const { project } = await api('/projects', { method: 'POST', body: JSON.stringify({ templateId: template.id, title: `Untitled ${category.name}`, content }) });
      nav(`/studio/${project.id}`);
    } catch (e) { setError(e.message); }
    finally { setBusy(''); setScratchOpen(false); }
  }

  async function duplicateProject(project) {
    setBusy(project.id);
    setError('');
    try {
      const { project: copy } = await api(`/projects/${project.id}/duplicate`, { method: 'POST' });
      setProjects(value => [copy, ...value]);
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  async function deleteProject(project) {
    if (!window.confirm(`Delete "${project.title}"? This cannot be undone.`)) return;
    setError('');
    try {
      await api(`/projects/${project.id}`, { method: 'DELETE' });
      setProjects(value => value.filter(item => item.id !== project.id));
    } catch (e) { setError(e.message); }
  }

  async function duplicateResume(resume) {
    setBusy(resume.id);
    setError('');
    try {
      const { resume: copy } = await api(`/resumes/${resume.id}/duplicate`, { method: 'POST' });
      setResumes(value => [copy, ...value]);
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  async function deleteResume(resume) {
    if (!window.confirm(`Delete "${resume.title}"? This cannot be undone.`)) return;
    setError('');
    try {
      await api(`/resumes/${resume.id}`, { method: 'DELETE' });
      setResumes(value => value.filter(item => item.id !== resume.id));
    } catch (e) { setError(e.message); }
  }

  const recent = [...projects.map(item => ({ ...item, kind: 'project' })), ...resumes.map(item => ({ ...item, kind: 'resume' }))]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 6);

  return <div className="creation-home">
    <section className="creation-hero">
      <div className="creation-hero-copy"><span className="studio-eyebrow creation-hero-brand"><Sparkles size={14}/> easyjob AI RESUME BUILDER</span><h1>What would you like to create?</h1><p>Start with an ATS-ready design, tailor every detail for your target role, and keep your career documents in one place.</p>
        <label className="creation-search"><Search size={20}/><input ref={searchInputRef} value={search} onChange={event => setSearch(event.target.value)} placeholder="What would you like to create?" aria-label="Search templates"/><kbd>/</kbd></label>
        <div className="creation-quick-actions"><button type="button" onClick={createFromScratch}><FilePlus size={16}/> Create from scratch</button><Link to="/templates/resume"><FileText size={16}/> Browse CV templates <ArrowRight size={14}/></Link></div>
      </div>
      <div className="creation-hero-art" aria-hidden="true"><div className="hero-sheet hero-sheet-back"/><div className="hero-sheet hero-sheet-front"><span/><i/><i/><i/><i/><b/></div><div className="hero-orbit"><Sparkles size={21}/></div></div>
    </section>

    {error && <div className="alert error" role="alert">{error}</div>}
    <section className="creation-categories">
      <div className="creation-section-heading"><div><span className="studio-eyebrow">EXPLORE BY CATEGORY</span><h2>Popular categories</h2></div><button type="button" onClick={() => setActiveCategory('')}>View all <ArrowRight size={14}/></button></div>
      {loading ? <div className="studio-skeleton-row"><i/><i/><i/><i/><i/></div> : <div className="creation-category-row">
        <button className={`creation-category-chip ${!activeCategory ? 'selected' : ''}`} onClick={() => setActiveCategory('')}><LayoutTemplate size={17}/><span>All templates</span></button>
        {categories.map(category => {
          const Icon = categoryIcons[category.slug] || Palette;
          return <Link key={category.slug} className={`creation-category-chip ${activeCategory === category.slug ? 'selected' : ''}`} to={`/templates/${category.slug}`} onClick={event => { event.preventDefault(); setActiveCategory(category.slug); }}><Icon size={17}/><span>{category.name}</span></Link>;
        })}
      </div>}
    </section>

    {loading ? <div className="studio-template-grid">{[1,2,3,4].map(item => <div className="studio-template-skeleton" key={item}/>)}</div> : <>
      <section className="creation-template-section">
        <div className="creation-section-heading"><div><span className="studio-eyebrow">HANDPICKED FOR YOU</span><h2>{search || activeCategory ? 'Featured templates' : 'Featured templates'}</h2></div><Link to="/templates">Browse marketplace <ArrowRight size={14}/></Link></div>
        <div className="studio-template-grid">{featured.length ? featured.map(template => <TemplateCard key={template.id} template={template} onUse={useTemplate} onPreview={setPreview}/>) : <div className="studio-empty">No featured templates match your search. Try another term or category.</div>}</div>
      </section>
      <section className="creation-template-section">
        <div className="creation-section-heading"><div><span className="studio-eyebrow">DESIGNED TO GET YOU STARTED</span><h2>Recommended templates</h2></div><Link to="/templates">See all designs <ArrowRight size={14}/></Link></div>
        <div className="studio-template-grid">{recommended.length ? recommended.map(template => <TemplateCard key={template.id} template={template} onUse={useTemplate} onPreview={setPreview}/>) : <div className="studio-empty">Browse the marketplace for more designs.</div>}</div>
      </section>
    </>}

    <section className="creation-project-section">
      <div className="creation-section-heading"><div><span className="studio-eyebrow">YOUR WORKSPACE</span><h2>My projects</h2><p>Your recently edited creations and CVs.</p></div><Link to="/templates">Start a project <Plus size={14}/></Link></div>
      {loading ? <div className="studio-skeleton-row"><i/><i/><i/></div> : recent.length ? <div className="studio-project-grid">{recent.map(item => <article className="studio-project-card" key={`${item.kind}-${item.id}`}>
        <button type="button" className="studio-project-preview" onClick={() => nav(item.kind === 'resume' ? `/editor/${item.id}` : `/studio/${item.id}`)}>{item.kind === 'resume' ? <div className={`template-thumb thumb-${item.template}`}><i/><i/><i/><i/><i/></div> : <CreationPreview template={item} content={item.content} accentColor={item.accentColor} fontFamily={item.fontFamily} compact/>}</button>
        <div className="studio-project-info"><div><span>{item.kind === 'resume' ? 'Resume and CV' : item.categorySlug?.replaceAll('-', ' ')}</span><h3>{item.title}</h3><small>Edited {new Date(item.updatedAt).toLocaleDateString()}</small></div>
          <div className="studio-project-actions"><button type="button" onClick={() => item.kind === 'resume' ? nav(`/editor/${item.id}`) : nav(`/studio/${item.id}`)} aria-label={`Open ${item.title}`}><ArrowRight size={14}/></button>
            <button type="button" onClick={() => item.kind === 'resume' ? duplicateResume(item) : duplicateProject(item)} aria-label={`Duplicate ${item.title}`} disabled={busy === item.id}><Plus size={14}/></button>
            <button type="button" onClick={() => item.kind === 'resume' ? deleteResume(item) : deleteProject(item)} aria-label={`Delete ${item.title}`}><Trash2 size={14}/></button>
          </div>
        </div>
      </article>)}</div> : <div className="studio-project-empty"><FileText size={24}/><h3>Your projects will appear here</h3><p>Choose a template or create a CV to start building your workspace.</p><button className="studio-primary-button" onClick={createFromScratch}><Plus size={15}/> Create a CV</button></div>}
    </section>

    {busy && <div className="studio-toast" role="status"><LoaderCircle className="spin"/> Preparing your design…</div>}
    {preview && <div className="studio-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setPreview(null)}><div className="studio-preview-modal" role="dialog" aria-modal="true" aria-label={`Preview ${preview.name}`}><div className="studio-modal-head"><div><span className="studio-eyebrow">{preview.categoryName}</span><h2>{preview.name}</h2><p>{preview.description}</p></div><button type="button" onClick={() => setPreview(null)} aria-label="Close preview">×</button></div><div className="studio-modal-preview">{preview.editorType === 'resume' ? <div className={`template-thumb thumb-${preview.resumeTemplate}`}><i/><i/><i/><i/><i/></div> : <CreationPreview template={preview} content={preview.defaultContent} accentColor={preview.palette?.accent}/>}</div><div className="studio-modal-actions"><button className="studio-secondary-button" type="button" onClick={() => setPreview(null)}>Close</button><button className="studio-primary-button" type="button" onClick={() => useTemplate(preview)}>Use this template <ArrowRight size={14}/></button></div></div></div>}
    {scratchOpen && <div className="studio-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setScratchOpen(false)}><div className="studio-preview-modal studio-scratch-modal" role="dialog" aria-modal="true" aria-label="Create from scratch"><div className="studio-modal-head"><div><span className="studio-eyebrow">START WITH A BLANK CANVAS</span><h2>Choose what to create</h2><p>We’ll open the right editor with an empty project.</p></div><button type="button" onClick={() => setScratchOpen(false)} aria-label="Close create dialog">×</button></div><div className="studio-scratch-grid">{categories.map(category => <button key={category.slug} type="button" onClick={() => createScratchForCategory(category)} disabled={busy !== ''}><strong>{category.name}</strong><small>{category.description}</small><ArrowRight size={14}/></button>)}</div></div></div>}
  </div>;
}
