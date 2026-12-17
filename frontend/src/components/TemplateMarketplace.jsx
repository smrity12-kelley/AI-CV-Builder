import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, LoaderCircle, Search, Sparkles } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { blankCV, templates as resumeTemplates } from '../data';
import CreationPreview from './CreationPreview';
import TemplateArtwork from './TemplateArtwork';
import './CreationStudio.css';

export default function TemplateMarketplace() {
  const { category: categoryParam } = useParams();
  const nav = useNavigate();
  const [categories, setCategories] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/templates/categories'), api('/templates')]).then(([categoryData, templateData]) => {
      const resumeCategory = categoryData.categories.find(item => item.slug === 'resume');
      const resumeItems = resumeTemplates.map(item => ({
        id: `resume-${item.id}`, name: item.name, description: item.tag, categorySlug: 'resume',
        categoryName: resumeCategory?.name || 'Resume and CV', editorType: 'resume', layoutType: 'document',
        palette: { background: '#FFFFFF', accent: '#2563eb', foreground: '#0f172a' }, resumeTemplate: item.id
      }));
      setCategories(categoryData.categories);
      setTemplates([...templateData.templates.filter(item => item.categorySlug !== 'resume'), ...resumeItems]);
    }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape') setPreview(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const category = categories.find(item => item.slug === categoryParam);
  const filtered = useMemo(() => templates.filter(item =>
    (!categoryParam || item.categorySlug === categoryParam) &&
    (!search || `${item.name} ${item.description} ${item.categoryName}`.toLowerCase().includes(search.toLowerCase()))
  ), [templates, categoryParam, search]);

  async function useTemplate(template) {
    setBusy(template.id);
    setError('');
    try {
      if (template.editorType === 'resume') {
        const { resume } = await api('/resumes', { method: 'POST', body: JSON.stringify({ title: `${template.name} CV`, template: template.resumeTemplate, accentColor: '#2563eb', content: blankCV }) });
        nav(`/editor/${resume.id}`);
      } else {
        const { project } = await api('/projects', { method: 'POST', body: JSON.stringify({ templateId: template.id }) });
        nav(`/studio/${project.id}`);
      }
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  if (loading) return <div className="studio-page-loading"><LoaderCircle className="spin"/> Loading design templates…</div>;
  return <div className="template-marketplace-page">
    <div className="template-marketplace-top"><Link to="/"><ArrowLeft size={15}/> Back to studio</Link><span><Sparkles size={14}/> TEMPLATE MARKETPLACE</span></div>
    <header className="template-marketplace-heading"><div><span className="studio-eyebrow">{category?.name || 'ALL CATEGORIES'}</span><h1>{category ? `${category.name} templates` : 'Find a design for your next idea'}</h1><p>{category?.description || 'Explore professionally structured, editable templates for work, business and personal projects.'}</p></div><label className="creation-search"><Search size={18}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search templates" aria-label="Search templates"/></label></header>
    <nav className="template-marketplace-filters" aria-label="Filter by category"><Link className={!categoryParam ? 'active' : ''} to="/templates">All designs</Link>{categories.map(item => <Link className={categoryParam === item.slug ? 'active' : ''} to={`/templates/${item.slug}`} key={item.slug}>{item.name}</Link>)}</nav>
    {error && <div className="alert error" role="alert">{error}</div>}
    <div className="studio-template-grid marketplace-grid">{filtered.map(template => <article className="studio-template-card" key={template.id}>
      <button className="studio-template-thumb" type="button" onClick={() => setPreview(template)} aria-label={`Preview ${template.name}`}>
        <TemplateArtwork template={template}/>
        <span className="studio-preview-hint">Preview</span>
      </button>
      <div className="studio-template-body"><div><span className="studio-template-category">{template.categoryName}</span><h3>{template.name}</h3><p>{template.description}</p></div><button className="studio-use-button" type="button" disabled={busy === template.id} onClick={() => useTemplate(template)}>{busy === template.id ? <LoaderCircle className="spin" size={14}/> : null}Use template <ArrowRight size={14}/></button></div>
    </article>)}</div>
    {!filtered.length && <div className="studio-empty">No templates found. Adjust your search or browse another category.</div>}
    {preview && <div className="studio-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setPreview(null)}><div className="studio-preview-modal" role="dialog" aria-modal="true" aria-label={`Preview ${preview.name}`}><div className="studio-modal-head"><div><span className="studio-eyebrow">{preview.categoryName}</span><h2>{preview.name}</h2><p>{preview.description}</p></div><button type="button" onClick={() => setPreview(null)} aria-label="Close preview">×</button></div><div className="studio-modal-preview">{preview.editorType === 'resume' ? <div className={`template-thumb thumb-${preview.resumeTemplate}`}><i/><i/><i/><i/><i/></div> : <CreationPreview template={preview} content={preview.defaultContent} accentColor={preview.palette?.accent}/>}</div><div className="studio-modal-actions"><button className="studio-secondary-button" type="button" onClick={() => setPreview(null)}>Close</button><button className="studio-primary-button" type="button" onClick={() => useTemplate(preview)}>Use this template <ArrowRight size={14}/></button></div></div></div>}
  </div>;
}
