import React from 'react';
import { Bookmark, Heart, MessageCircle, Play, Send, Star } from 'lucide-react';
import './TemplateArtwork.css';

// Each template category gets a scene drawn in the real shape of that format.
const CATEGORY_SCENES = {
  resume: 'resume',
  'cover-letter': 'letter',
  'social-media': 'editorial',
  instagram: 'instagram',
  linkedin: 'linkedin',
  youtube: 'youtube',
  marketing: 'poster',
  presentations: 'slide',
  business: 'brief',
  hr: 'hiring',
  'job-description': 'jobdesc',
  'interview-documents': 'scorecard',
  'graphic-design': 'graphic',
  certificates: 'certificate',
  portfolio: 'portfolio'
};

// Resume templates: page layout and accent chosen to suit the profession each one targets.
const RESUME_LOOKS = {
  modern: { layout: 'band', accent: '#2563eb', role: 'Product Manager' },
  executive: { layout: 'band', accent: '#1e3a5f', role: 'Operations Director' },
  professional: { layout: 'band', accent: '#0f766e', role: 'Account Manager' },
  fresher: { layout: 'band', accent: '#0ea5e9', role: 'Graduate Engineer' },
  software: { layout: 'sidebar', accent: '#0f172a', role: 'Software Developer', extra: 'code' },
  technical: { layout: 'sidebar', accent: '#134e4a', role: 'Systems Engineer', extra: 'code' },
  dublin: { layout: 'sidebar', accent: '#334155', role: 'Business Analyst' },
  'data-analyst': { layout: 'sidebar', accent: '#1d4ed8', role: 'Data Analyst', extra: 'chart' },
  classic: { layout: 'centered', accent: '#1f2937', role: 'Finance Associate' },
  academic: { layout: 'centered', accent: '#7c2d12', role: 'Research Fellow', serif: true },
  minimal: { layout: 'centered', accent: '#111827', role: 'UX Writer' },
  ats: { layout: 'centered', accent: '#374151', role: 'Project Coordinator' },
  compact: { layout: 'centered', accent: '#4338ca', role: 'Sales Executive' },
  creative: { layout: 'creative', accent: '#c2410c', role: 'Visual Designer' }
};

function Lines({ count, className = '' }) {
  return <div className={`ta-lines ${className}`}>{Array.from({ length: count }, (_, index) => <i key={index}/>)}</div>;
}

function ResumeScene({ id }) {
  const look = RESUME_LOOKS[id] || RESUME_LOOKS.modern;
  return <div className={`ta-scene ta-resume ta-resume--${look.layout}`} style={{ '--a': look.accent }}>
    <div className="ta-page ta-page--behind"/>
    <div className={`ta-page ta-cv${look.serif ? ' ta-serif' : ''}`}>
      {look.layout === 'sidebar' && <aside className="ta-cv-side">
        <span className="ta-avatar"/>
        <Lines count={3}/>
        {look.extra === 'chart' && <div className="ta-mini-bars"><i/><i/><i/><i/></div>}
        {look.extra === 'code' && <code className="ta-code">{'</>'}</code>}
        <Lines count={3}/>
      </aside>}
      <div className="ta-cv-main">
        <header className="ta-cv-head">
          {look.layout === 'creative' && <span className="ta-blob"/>}
          <b>Alex Morgan</b>
          <small>{look.role}</small>
        </header>
        <span className="ta-cv-h"/>
        <Lines count={3}/>
        <span className="ta-cv-h"/>
        <Lines count={4}/>
        <span className="ta-cv-h"/>
        <div className="ta-chips"><i/><i/><i/></div>
      </div>
    </div>
  </div>;
}

function LetterScene() {
  return <div className="ta-scene ta-letter">
    <div className="ta-page ta-letter-page">
      <div className="ta-letter-head"><b>Alex Morgan</b><Lines count={1}/></div>
      <Lines count={1} className="ta-letter-date"/>
      <p className="ta-letter-greet">Dear Hiring Manager,</p>
      <Lines count={4}/>
      <Lines count={3}/>
      <p className="ta-letter-sign">Sincerely,</p>
      <svg className="ta-signature" viewBox="0 0 90 24" aria-hidden="true">
        <path d="M2 18c6-11 11-15 13-10s-5 12 2 8 9-15 13-11-2 11 4 9 11-9 15-7 6 7 13 2 11-7 24-5"/>
      </svg>
    </div>
  </div>;
}

function EditorialScene() {
  return <div className="ta-scene ta-editorial">
    <div className="ta-post ta-editorial-post">
      <span className="ta-kicker">Issue 07 · Careers</span>
      <strong>The Weekly<br/><em>Edit</em></strong>
      <div className="ta-editorial-image"><span className="ta-sun"/></div>
      <Lines count={2}/>
    </div>
  </div>;
}

function InstagramScene() {
  return <div className="ta-scene ta-instagram">
    <div className="ta-post ta-ig-post">
      <div className="ta-ig-top"><span className="ta-ig-avatar"/><Lines count={1}/></div>
      <div className="ta-ig-image"><strong>NEW DROP</strong></div>
      <div className="ta-ig-actions"><Heart/><MessageCircle/><Send/><Bookmark className="ta-ig-save"/></div>
    </div>
  </div>;
}

function LinkedinScene() {
  return <div className="ta-scene ta-linkedin">
    <div className="ta-li-card">
      <div className="ta-li-banner"><strong>Building products<br/>people love</strong><span/><span/></div>
      <div className="ta-li-body"><span className="ta-li-avatar"/><div><b>Alex Morgan</b><Lines count={2}/></div></div>
    </div>
  </div>;
}

function YoutubeScene() {
  return <div className="ta-scene ta-youtube">
    <div className="ta-yt-frame">
      <strong>5 CV<br/>MISTAKES</strong>
      <span className="ta-yt-shape"/>
      <span className="ta-yt-play"><Play/></span>
      <small className="ta-yt-time">12:04</small>
      <i className="ta-yt-progress"/>
    </div>
  </div>;
}

function PosterScene() {
  return <div className="ta-scene ta-poster">
    <div className="ta-post ta-poster-sheet">
      <span className="ta-kicker">Spring campaign</span>
      <strong>LAUNCH<br/>WEEK</strong>
      <span className="ta-poster-badge">NEW</span>
      <Lines count={2}/>
    </div>
  </div>;
}

function SlideScene() {
  return <div className="ta-scene ta-slide">
    <div className="ta-slide-frame">
      <div><span className="ta-kicker">Quarterly review</span><strong>Strategy<br/>in focus</strong><Lines count={2}/></div>
      <div className="ta-slide-bars"><i/><i/><i/><i/><i/></div>
      <small>01</small>
    </div>
  </div>;
}

function BriefScene() {
  return <div className="ta-scene ta-brief">
    <div className="ta-page ta-brief-page">
      <span className="ta-kicker">Business brief</span>
      <div className="ta-kpis"><i/><i/><i/></div>
      <svg className="ta-brief-chart" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
        <path className="ta-area" d="M0 30 L14 24 L28 26 L42 16 L56 19 L70 9 L84 12 L100 4 L100 34 L0 34 Z"/>
        <path className="ta-line" d="M0 30 L14 24 L28 26 L42 16 L56 19 L70 9 L84 12 L100 4"/>
      </svg>
      <Lines count={3}/>
    </div>
  </div>;
}

function HiringScene() {
  return <div className="ta-scene ta-hiring">
    <div className="ta-hiring-card">
      <span className="ta-kicker">Join the team</span>
      <strong>We're<br/>hiring</strong>
      <div className="ta-faces"><i/><i/><i/><i/></div>
      <div className="ta-tags"><span>Design</span><span>Engineering</span><span>Sales</span></div>
    </div>
  </div>;
}

function JobDescScene() {
  return <div className="ta-scene ta-jobdesc">
    <div className="ta-page ta-jd-page">
      <b className="ta-jd-title">Product Designer</b>
      <div className="ta-tags"><span>Full-time</span><span>Remote</span></div>
      <span className="ta-cv-h"/>
      <Lines count={3} className="ta-bullets"/>
      <span className="ta-cv-h"/>
      <Lines count={3} className="ta-bullets"/>
    </div>
  </div>;
}

function ScorecardScene() {
  const rows = [4, 5, 3, 4];
  return <div className="ta-scene ta-scorecard">
    <div className="ta-score-card">
      <div className="ta-score-head"><b>Interview scorecard</b><span className="ta-score-total">4.0</span></div>
      {rows.map((filled, row) => <div className="ta-score-row" key={row}>
        <i className="ta-score-label"/>
        <span>{Array.from({ length: 5 }, (_, index) => <Star key={index} className={index < filled ? 'on' : ''}/>)}</span>
      </div>)}
    </div>
  </div>;
}

function GraphicScene() {
  return <div className="ta-scene ta-graphic">
    <span className="ta-g-circle"/>
    <span className="ta-g-square"/>
    <span className="ta-g-grid"/>
    <strong>BOLD<br/>IDEAS</strong>
    <small>Announcement · 2026</small>
  </div>;
}

function CertificateScene() {
  return <div className="ta-scene ta-certificate">
    <div className="ta-cert">
      <span className="ta-cert-title">CERTIFICATE</span>
      <em>of Achievement</em>
      <b>Alex Morgan</b>
      <Lines count={1}/>
      <svg className="ta-seal" viewBox="0 0 40 52" aria-hidden="true">
        <path className="ta-ribbon" d="M12 30 L8 50 L15 45 L20 51 L20 32 Z M28 30 L32 50 L25 45 L20 51 L20 32 Z"/>
        <circle cx="20" cy="20" r="17"/>
        <circle className="ta-seal-inner" cx="20" cy="20" r="12"/>
      </svg>
    </div>
  </div>;
}

function PortfolioScene() {
  return <div className="ta-scene ta-portfolio">
    <div className="ta-pf-card">
      <div className="ta-pf-nav"><b>Studio Mira</b><Lines count={3}/></div>
      <div className="ta-pf-grid"><i/><i/><i/><i/><i/></div>
    </div>
  </div>;
}

const SCENES = {
  resume: ResumeScene,
  letter: LetterScene,
  editorial: EditorialScene,
  instagram: InstagramScene,
  linkedin: LinkedinScene,
  youtube: YoutubeScene,
  poster: PosterScene,
  slide: SlideScene,
  brief: BriefScene,
  hiring: HiringScene,
  jobdesc: JobDescScene,
  scorecard: ScorecardScene,
  graphic: GraphicScene,
  certificate: CertificateScene,
  portfolio: PortfolioScene
};

export function getSceneKey(template) {
  if (template.editorType === 'resume') return 'resume';
  return CATEGORY_SCENES[template.categorySlug] || 'brief';
}

export default function TemplateArtwork({ template }) {
  const key = getSceneKey(template);
  const Scene = SCENES[key];
  return <div className={`studio-template-artwork ta-kind-${key}`} aria-hidden="true">
    <Scene id={template.resumeTemplate}/>
  </div>;
}
