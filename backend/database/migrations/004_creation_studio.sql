ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS creation_categories (
  slug VARCHAR(60) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(240) NOT NULL,
  editor_type VARCHAR(30) NOT NULL CHECK (editor_type IN ('resume','document','graphic','presentation')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creation_templates (
  id VARCHAR(80) PRIMARY KEY,
  category_slug VARCHAR(60) NOT NULL REFERENCES creation_categories(slug) ON DELETE RESTRICT,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  popular BOOLEAN NOT NULL DEFAULT FALSE,
  editor_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  palette JSONB NOT NULL DEFAULT '{}'::jsonb,
  layout_type VARCHAR(30) NOT NULL DEFAULT 'document',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS creation_templates_category_idx ON creation_templates(category_slug);
CREATE INDEX IF NOT EXISTS creation_templates_discovery_idx ON creation_templates(featured DESC, popular DESC, name);

CREATE TABLE IF NOT EXISTS creation_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  template_id VARCHAR(80) NOT NULL REFERENCES creation_templates(id) ON DELETE RESTRICT,
  category_slug VARCHAR(60) NOT NULL REFERENCES creation_categories(slug) ON DELETE RESTRICT,
  title VARCHAR(160) NOT NULL,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  accent_color VARCHAR(20) NOT NULL DEFAULT '#4F46E5',
  font_family VARCHAR(80) NOT NULL DEFAULT 'Arial',
  layout VARCHAR(30) NOT NULL DEFAULT 'standard',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS creation_projects_user_updated_idx ON creation_projects(user_id, updated_at DESC);

INSERT INTO creation_categories(slug,name,description,editor_type) VALUES
('resume','Resume and CV','Create a polished, role-specific resume using the existing CV editor.','resume'),
('cover-letter','Cover Letters','Write a focused application letter for a specific opportunity.','document'),
('social-media','Social Media Content','Draft branded social media copy and creative assets.','graphic'),
('instagram','Instagram Posts and Stories','Create square posts and vertical story graphics.','graphic'),
('linkedin','LinkedIn Posts and Banners','Create professional LinkedIn posts and profile banners.','graphic'),
('youtube','YouTube Thumbnails','Design clear, high-contrast video thumbnail artwork.','graphic'),
('marketing','Marketing Posters','Create promotional posters with a clear message and call to action.','graphic'),
('presentations','Presentations','Build presentation cover slides and supporting slide layouts.','presentation'),
('business','Business Documents','Prepare professional, reusable business documents.','document'),
('hr','HR and Recruitment','Create practical recruitment and people-operation documents.','document'),
('job-description','Job Descriptions','Draft clear role descriptions with responsibilities and requirements.','document'),
('interview-documents','HR Interview Documents','Prepare structured interview plans and evaluation forms.','document'),
('graphic-design','Graphic Design','Create general-purpose visual compositions and announcements.','graphic'),
('certificates','Professional Certificates','Design formal, editable recognition certificates.','graphic'),
('portfolio','Portfolio and Personal Branding','Present work, services and personal brand information.','graphic')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO creation_templates(id,category_slug,name,description,featured,popular,editor_fields,default_content,palette,layout_type) VALUES
('resume-modern','resume','Modern professional CV','A clean, ATS-conscious layout for a wide range of roles.',TRUE,TRUE,'[]','{}','{"background":"#FFFFFF","accent":"#4F46E5","foreground":"#111827"}','document'),
('cover-letter-classic','cover-letter','Classic application letter','A balanced business-letter structure with a clear opening and close.',TRUE,TRUE,'[{"key":"title","label":"Letter heading","type":"text"},{"key":"subtitle","label":"Target role or company","type":"text"},{"key":"body","label":"Letter content","type":"textarea"},{"key":"footer","label":"Sign-off","type":"text"}]','{"title":"Application for [role]","subtitle":"[Company name]","body":"Dear Hiring Manager,\\n\\n[Explain your interest and relevant experience using accurate details from your background.]\\n\\n[Connect your experience to the role requirements.]","footer":"Sincerely,\\n[Your name]"}','{"background":"#FFFFFF","accent":"#4F46E5","foreground":"#111827"}','document'),
('social-editorial','social-media','Editorial social post','A text-led layout for informative, professional social content.',FALSE,TRUE,'[{"key":"title","label":"Post title","type":"text"},{"key":"subtitle","label":"Supporting line","type":"text"},{"key":"body","label":"Post copy","type":"textarea"},{"key":"footer","label":"Call to action or attribution","type":"text"}]','{"title":"A new idea worth sharing","subtitle":"Your point of view, clearly presented","body":"[Write an original message for your audience.]","footer":"[Optional call to action]"}','{"background":"#EDE9FE","accent":"#7C3AED","foreground":"#111827"}','graphic'),
('instagram-square','instagram','Instagram square feature','A square composition for an announcement, quote or launch post.',TRUE,TRUE,'[{"key":"title","label":"Main message","type":"text"},{"key":"subtitle","label":"Supporting line","type":"text"},{"key":"body","label":"Caption or detail","type":"textarea"},{"key":"footer","label":"Handle or call to action","type":"text"}]','{"title":"Make your next idea count","subtitle":"A clear message for your community","body":"[Add a concise detail or campaign message.]","footer":"@[yourhandle]"}','{"background":"#EDE9FE","accent":"#7C3AED","foreground":"#111827"}','square'),
('linkedin-banner','linkedin','LinkedIn professional banner','A restrained banner for a professional profile or announcement.',FALSE,TRUE,'[{"key":"title","label":"Headline","type":"text"},{"key":"subtitle","label":"Specialty or supporting line","type":"text"},{"key":"body","label":"Short description","type":"textarea"},{"key":"footer","label":"Website or contact","type":"text"}]','{"title":"Your work. Your point of view.","subtitle":"[Professional specialty]","body":"[Describe your focus in one concise sentence.]","footer":"[yourwebsite.com]"}','{"background":"#EFF6FF","accent":"#2563EB","foreground":"#111827"}','banner'),
('youtube-contrast','youtube','High-contrast video thumbnail','A bold 16:9 title card designed for readable video topics.',TRUE,FALSE,'[{"key":"title","label":"Video title","type":"text"},{"key":"subtitle","label":"Series or topic","type":"text"},{"key":"body","label":"Supporting detail","type":"textarea"},{"key":"footer","label":"Channel name","type":"text"}]','{"title":"The guide you need","subtitle":"[Video topic]","body":"[One short supporting promise or detail.]","footer":"[Channel name]"}','{"background":"#111827","accent":"#F59E0B","foreground":"#FFFFFF"}','thumbnail'),
('marketing-promo','marketing','Campaign announcement poster','A message-first poster with space for a concise campaign description.',FALSE,TRUE,'[{"key":"title","label":"Campaign headline","type":"text"},{"key":"subtitle","label":"Offer or event detail","type":"text"},{"key":"body","label":"Description","type":"textarea"},{"key":"footer","label":"Call to action","type":"text"}]','{"title":"A moment to make an impact","subtitle":"[Event, product or campaign]","body":"[Describe the audience benefit clearly and truthfully.]","footer":"[Action and destination]"}','{"background":"#ECFDF5","accent":"#059669","foreground":"#111827"}','poster'),
('presentation-cover','presentations','Presentation cover slide','A focused 16:9 title slide with speaker and context fields.',TRUE,TRUE,'[{"key":"title","label":"Presentation title","type":"text"},{"key":"subtitle","label":"Subtitle or purpose","type":"text"},{"key":"body","label":"Key points","type":"textarea"},{"key":"footer","label":"Presenter or date","type":"text"}]','{"title":"[Presentation title]","subtitle":"[Purpose or audience]","body":"[Key point one]\\n[Key point two]\\n[Key point three]","footer":"[Presenter name] · [Date]"}','{"background":"#111827","accent":"#7C3AED","foreground":"#FFFFFF"}','slide'),
('business-brief','business','Business brief','A clear one-page structure for a proposal, overview or internal brief.',FALSE,TRUE,'[{"key":"title","label":"Document title","type":"text"},{"key":"subtitle","label":"Audience or purpose","type":"text"},{"key":"body","label":"Main content","type":"textarea"},{"key":"footer","label":"Owner or next step","type":"text"}]','{"title":"[Brief title]","subtitle":"[Audience and purpose]","body":"[Summarize the context, recommendation and supporting details.]","footer":"[Owner · Next step]"}','{"background":"#FFFFFF","accent":"#4F46E5","foreground":"#111827"}','document'),
('hr-recruitment-kit','hr','Recruitment overview','A reusable overview for communicating a hiring process or candidate brief.',FALSE,FALSE,'[{"key":"title","label":"Recruitment document title","type":"text"},{"key":"subtitle","label":"Team or role","type":"text"},{"key":"body","label":"Process and key details","type":"textarea"},{"key":"footer","label":"Contact or next step","type":"text"}]','{"title":"Recruitment overview","subtitle":"[Team or role]","body":"[Describe the hiring process, decision stages and candidate information accurately.]","footer":"[Recruitment contact]"}','{"background":"#F8FAFC","accent":"#4F46E5","foreground":"#111827"}','document'),
('job-description-role','job-description','Structured job description','An accessible role description with clear responsibilities and requirements.',TRUE,FALSE,'[{"key":"title","label":"Role title","type":"text"},{"key":"subtitle","label":"Team, location or work arrangement","type":"text"},{"key":"body","label":"Responsibilities and requirements","type":"textarea"},{"key":"footer","label":"Application instructions","type":"text"}]','{"title":"[Role title]","subtitle":"[Team] · [Location / work arrangement]","body":"Responsibilities\\n• [Add a verified role responsibility]\\n• [Add another responsibility]\\n\\nRequirements\\n• [Add a genuine requirement]\\n• [Add a preferred qualification]","footer":"[How to apply]"}','{"background":"#FFFFFF","accent":"#4F46E5","foreground":"#111827"}','document'),
('interview-scorecard','interview-documents','Structured interview scorecard','A consistent interview worksheet with competency prompts and notes.',FALSE,FALSE,'[{"key":"title","label":"Interview guide title","type":"text"},{"key":"subtitle","label":"Role and interview stage","type":"text"},{"key":"body","label":"Questions and evaluation notes","type":"textarea"},{"key":"footer","label":"Interviewer or date","type":"text"}]','{"title":"Interview guide","subtitle":"[Role] · [Interview stage]","body":"Opening\\n[Candidate introduction prompt]\\n\\nRole experience\\n[Role-relevant question]\\n\\nEvidence and follow-up\\n[Notes and follow-up prompt]","footer":"[Interviewer] · [Date]"}','{"background":"#FFFFFF","accent":"#4F46E5","foreground":"#111827"}','document'),
('graphic-announcement','graphic-design','Modern announcement graphic','A flexible visual announcement with one headline and supporting copy.',FALSE,FALSE,'[{"key":"title","label":"Main headline","type":"text"},{"key":"subtitle","label":"Supporting message","type":"text"},{"key":"body","label":"Additional detail","type":"textarea"},{"key":"footer","label":"Date, handle or action","type":"text"}]','{"title":"[Announcement headline]","subtitle":"[Supporting message]","body":"[Add the relevant details.]","footer":"[Date or call to action]"}','{"background":"#EDE9FE","accent":"#7C3AED","foreground":"#111827"}','square'),
('professional-certificate','certificates','Professional recognition certificate','A formal certificate layout for accurately recording recognition.',FALSE,FALSE,'[{"key":"title","label":"Certificate heading","type":"text"},{"key":"subtitle","label":"Recipient name","type":"text"},{"key":"body","label":"Recognition or completion statement","type":"textarea"},{"key":"footer","label":"Issuer and date","type":"text"}]','{"title":"Certificate of Recognition","subtitle":"[Recipient name]","body":"This certificate recognizes [specific accomplishment or participation].","footer":"[Issuing organization] · [Date]"}','{"background":"#FFFBEB","accent":"#B45309","foreground":"#111827"}','certificate'),
('portfolio-intro','portfolio','Portfolio introduction','A personal-branding page to introduce work, services and contact details.',TRUE,FALSE,'[{"key":"title","label":"Your name or brand","type":"text"},{"key":"subtitle","label":"Professional focus","type":"text"},{"key":"body","label":"About and selected work","type":"textarea"},{"key":"footer","label":"Contact or portfolio URL","type":"text"}]','{"title":"[Your name or studio]","subtitle":"[Your professional focus]","body":"About\\n[Introduce your approach and background.]\\n\\nSelected work\\n[Describe work you can show and your contribution.]","footer":"[Portfolio or contact URL]"}','{"background":"#F8FAFC","accent":"#4F46E5","foreground":"#111827"}','portfolio')
ON CONFLICT (id) DO NOTHING;
