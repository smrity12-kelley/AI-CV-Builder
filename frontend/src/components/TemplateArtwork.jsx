import React from 'react';
import { Briefcase, Check, Code2, FileText, GraduationCap, LayoutTemplate, Palette, Sparkles, Target } from 'lucide-react';

const themes = {
  career: { label: 'CAREER PROFILE', profession: 'Professional', Icon: Briefcase },
  technology: { label: 'DIGITAL CRAFT', profession: 'Technology', Icon: Code2 },
  analytics: { label: 'INSIGHT & IMPACT', profession: 'Data & analytics', Icon: Target },
  creative: { label: 'VISUAL STORYTELLING', profession: 'Creative', Icon: Palette },
  business: { label: 'STRATEGY & LEADERSHIP', profession: 'Business', Icon: Briefcase },
  marketing: { label: 'CAMPAIGN CONCEPT', profession: 'Marketing', Icon: Target },
  people: { label: 'PEOPLE & CULTURE', profession: 'Human resources', Icon: GraduationCap },
  social: { label: 'SOCIAL EDITION', profession: 'Social media', Icon: Sparkles },
  presentation: { label: 'IDEAS IN FOCUS', profession: 'Presentations', Icon: LayoutTemplate },
  document: { label: 'EDITORIAL FORMAT', profession: 'Business documents', Icon: FileText },
  recognition: { label: 'MILESTONE', profession: 'Recognition', Icon: Check }
};

function getTheme(template) {
  if (template.editorType === 'resume') {
    const resumeThemes = {
      software: 'technology',
      technical: 'technology',
      'data-analyst': 'analytics',
      creative: 'creative',
      executive: 'business',
      fresher: 'career',
      academic: 'career',
      ats: 'career'
    };
    const key = resumeThemes[template.resumeTemplate] || 'career';
    return { key, ...themes[key] };
  }

  const categoryThemes = {
    'cover-letter': 'career',
    'social-media': 'social',
    instagram: 'social',
    linkedin: 'business',
    youtube: 'creative',
    marketing: 'marketing',
    presentations: 'presentation',
    business: 'business',
    hr: 'people',
    'job-description': 'people',
    'interview-documents': 'people',
    'graphic-design': 'creative',
    certificates: 'recognition',
    portfolio: 'creative'
  };
  const key = categoryThemes[template.categorySlug] || 'document';
  return { key, ...themes[key] };
}

export default function TemplateArtwork({ template }) {
  const theme = getTheme(template);
  const Icon = theme.Icon;

  return <div className={`studio-template-artwork artwork-${theme.key}`} aria-hidden="true">
    <div className="studio-artwork-window">
      <div className="studio-artwork-toolbar">
        <span><i/><i/><i/></span>
        <small>{theme.label}</small>
        <Icon size={13}/>
      </div>
      <div className="studio-artwork-cover">
        <div className="studio-artwork-copy">
          <span>{theme.profession}</span>
          <strong>{template.name}</strong>
          <small>{template.description}</small>
          <i className="studio-artwork-cta"/>
        </div>
        <div className="studio-artwork-visual">
          <div className="studio-artwork-orbit"/>
          <div className="studio-artwork-icon"><Icon size={28}/></div>
          <div className="studio-artwork-detail"><i/><i/><i/></div>
        </div>
      </div>
    </div>
    <span className="studio-artwork-tag">{theme.profession}</span>
  </div>;
}
