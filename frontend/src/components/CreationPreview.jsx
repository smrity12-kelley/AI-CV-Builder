import React from 'react';

export default function CreationPreview({ template, content = {}, accentColor, fontFamily = 'Arial', layout = 'standard', compact = false }) {
  const background = template?.palette?.background || '#FFFFFF';
  const accent = accentColor || template?.palette?.accent || '#2563eb';
  const foreground = template?.palette?.foreground || '#0f172a';
  const values = [content.title, content.subtitle, content.body, content.footer].filter(Boolean);
  return <article className={`creation-preview layout-${layout} kind-${template?.layoutType || 'document'} ${compact ? 'compact' : ''}`} style={{ '--creation-bg': background, '--creation-accent': accent, '--creation-foreground': foreground, '--creation-font': fontFamily }}>
    <div className="creation-preview-mark">{template?.categoryName || 'CREATION STUDIO'}</div>
    <h2>{content.title || 'Your headline'}</h2>
    {content.subtitle && <p className="creation-preview-subtitle">{content.subtitle}</p>}
    {content.body && <div className="creation-preview-body">{content.body.split('\n').map((line, index) => <p key={`${index}-${line}`}>{line || ' '}</p>)}</div>}
    {content.footer && <footer>{content.footer}</footer>}
    {!values.length && <div className="creation-preview-empty">Add content to preview your design.</div>}
  </article>;
}
