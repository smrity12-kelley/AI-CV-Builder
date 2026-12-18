import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dateRange, sortEducation } from '../resumeDates';
import { parseBold } from '../richText';
import { contactItems } from '../contactLinks';

// Text with **bold** parts rendered as <strong>.
function Rich({ text }) {
  return parseBold(text).map((segment, index) => segment.bold ? <strong key={index}>{segment.text}</strong> : <React.Fragment key={index}>{segment.text}</React.Fragment>);
}

const line = value => value?.trim();

function splitLongText(value, limit = 800) {
  const text = String(value || '');
  const parts = [];
  let remainder = text;
  while (remainder.length > limit) {
    let splitAt = Math.max(remainder.lastIndexOf(' ', limit), remainder.lastIndexOf('\n', limit));
    if (splitAt < limit / 2) splitAt = limit;
    else splitAt += 1;
    parts.push(remainder.slice(0, splitAt));
    remainder = remainder.slice(splitAt);
  }
  if (remainder) parts.push(remainder);
  return parts.length ? parts : [''];
}

function createBlocks(cv) {
  const blocks = [];
  // `continued` blocks carry the rest of an entry (extra bullets, long text) and sit tight under it.
  function addBlock(key, heading, content, continued = false) {
    blocks.push({
      key,
      element: <section data-resume-block className={continued ? 'resume-continued' : undefined} key={key}>
        {heading && <h2>{heading}</h2>}
        {content}
      </section>
    });
  }
  function addParagraphs(key, heading, text) {
    splitLongText(text).forEach((part, index) => {
      addBlock(`${key}-${index}`, index === 0 ? heading : '', <p key={`${key}-text-${index}`}><Rich text={part}/></p>, index > 0);
    });
  }

  if (line(cv.summary)) addParagraphs('summary', 'Professional Summary', cv.summary);

  const experience = cv.experience?.filter(item => item.role || item.company) || [];
  experience.forEach((item, index) => {
    const bullets = item.bullets?.filter(line) || [];
    const entry = <>
      <div className="resume-entry-top"><strong>{item.role}</strong><span>{dateRange(item, 'experience')}</span></div>
      <div className="resume-sub">{[item.company, item.location].filter(Boolean).join(' · ')}</div>
      {bullets[0] && <ul><li><Rich text={bullets[0]}/></li></ul>}
    </>;
    addBlock(`experience-${index}`, index === 0 ? 'Experience' : '', <div className="resume-entry">{entry}</div>);
    bullets.slice(1).forEach((bullet, bulletIndex) => {
      addBlock(`experience-${index}-bullet-${bulletIndex}`, '', <div className="resume-entry"><ul><li><Rich text={bullet}/></li></ul></div>, true);
    });
  });

  const education = sortEducation(cv.education?.filter(item => item.degree || item.school) || []);
  education.forEach((item, index) => {
    const details = item.details ? splitLongText(item.details) : [];
    addBlock(`education-${index}`, index === 0 ? 'Education' : '', <div className="resume-entry">
      <div className="resume-entry-top"><strong>{item.degree}</strong><span>{dateRange(item, 'education')}</span></div>
      <div className="resume-sub">{[item.school, item.location].filter(Boolean).join(' · ')}</div>
      {details[0] && <p><Rich text={details[0]}/></p>}
    </div>);
    details.slice(1).forEach((part, detailIndex) => {
      addBlock(`education-${index}-details-${detailIndex}`, '', <div className="resume-entry"><p><Rich text={part}/></p></div>, true);
    });
  });

  const projects = cv.projects?.filter(item => item.name || item.description) || [];
  projects.forEach((item, index) => {
    const descriptions = item.description ? splitLongText(item.description) : [];
    addBlock(`project-${index}`, index === 0 ? 'Projects' : '', <div className="resume-entry">
      <strong>{item.name}</strong>
      {item.link && <div className="resume-sub">{item.link}</div>}
      {descriptions[0] && <p><Rich text={descriptions[0]}/></p>}
    </div>);
    descriptions.slice(1).forEach((part, descriptionIndex) => {
      addBlock(`project-${index}-description-${descriptionIndex}`, '', <div className="resume-entry"><p><Rich text={part}/></p></div>, true);
    });
  });

  const skills = cv.skills?.map(line).filter(Boolean) || [];
  if (skills.length) addBlock('skills', 'Skills', <p>{skills.join('  ·  ')}</p>);

  const certifications = cv.certifications?.map(line).filter(Boolean) || [];
  certifications.forEach((certification, index) => {
    addBlock(`certification-${index}`, index === 0 ? 'Certifications' : '', <ul><li>{certification}</li></ul>, index > 0);
  });

  const languages = cv.languages?.map(line).filter(Boolean) || [];
  if (languages.length) addBlock('languages', 'Languages', <p>{languages.join(' · ')}</p>);
  if (cv.importedResumeText) addParagraphs('imported-text', 'Imported resume text', cv.importedResumeText);
  return blocks;
}

export default function ResumePreview({ cv, template = 'modern', accent = '#315dcc' }) {
  const personal = cv.personal || {};
  const design = cv.design || {};
  const spacing = design.spacing || 'standard';
  const layout = design.layout || 'single';
  const stackRef = useRef(null);
  const measureRef = useRef(null);
  const [pageWidth, setPageWidth] = useState(0);
  const [pagination, setPagination] = useState(null);
  const blocks = useMemo(() => createBlocks(cv), [cv]);
  const pages = pagination?.blocks === blocks ? pagination.pages : [blocks];
  const pageStyle = {
    '--accent': accent,
    '--cv-font': design.font || 'Arial, sans-serif',
    '--section-gap': spacing === 'compact' ? '9px' : spacing === 'relaxed' ? '20px' : '15px',
    '--page-padding': spacing === 'compact' ? '27px' : spacing === 'relaxed' ? '46px' : '38px'
  };
  const contacts = contactItems(personal);
  const header = <header className="resume-head">
    <h1>{personal.fullName || 'Your Name'}</h1>
    <div className="resume-headline">{personal.headline || 'Your professional title'}</div>
    <div className="resume-contact">{contacts.length
      ? contacts.map((item, index) => <React.Fragment key={`${item.text}-${index}`}>
        {index > 0 && '  ·  '}
        {item.href ? <a href={item.href} target={item.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer">{item.text}</a> : item.text}
      </React.Fragment>)
      : 'Email · Phone · Location · LinkedIn'}</div>
  </header>;

  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack) return undefined;
    const updateWidth = () => setPageWidth(Math.min(stack.getBoundingClientRect().width, 595));
    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(stack);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const measurePage = measureRef.current;
    if (!measurePage || !pageWidth) {
      setPagination({ blocks, pages: [blocks] });
      return;
    }

    const paperWidth = measurePage.getBoundingClientRect().width;
    const paperHeight = paperWidth * 297 / 210;
    const paperStyle = getComputedStyle(measurePage);
    const topPadding = parseFloat(paperStyle.paddingTop) || 0;
    const bottomPadding = parseFloat(paperStyle.paddingBottom) || 0;
    const headerElement = measurePage.querySelector('.resume-head');
    const headerHeight = headerElement
      ? headerElement.getBoundingClientRect().height
      : 0;
    const fullCapacity = paperHeight - topPadding - bottomPadding;
    let remaining = fullCapacity - headerHeight;
    let currentPage = [];
    const nextPages = [];
    let previousBottom = headerElement?.getBoundingClientRect().bottom;

    measurePage.querySelectorAll('[data-resume-block]').forEach((element, index) => {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      const marginTop = parseFloat(style.marginTop) || 0;
      const gap = previousBottom === undefined
        ? marginTop
        : Math.max(0, bounds.top - previousBottom);
      const height = bounds.height;
      let requiredSpace = gap + height;

      if (currentPage.length && requiredSpace > remaining) {
        nextPages.push(currentPage);
        currentPage = [];
        remaining = fullCapacity;
        requiredSpace = marginTop + height;
      }

      currentPage.push(blocks[index]);
      remaining -= requiredSpace;
      previousBottom = bounds.bottom;
    });

    if (currentPage.length || !nextPages.length) nextPages.push(currentPage);
    setPagination({ blocks, pages: nextPages });
  }, [blocks, pageWidth]);

  function pageClassName() {
    return `resume-sheet template-${template} layout-${layout}`;
  }

  return <div className="resume-preview-stack" ref={stackRef}>
    {pages.map((page, index) => <article className={pageClassName()} style={pageStyle} key={`page-${index}`}>
      {index === 0 && header}
      <div className={`resume-content layout-${layout}`}>{page.map(block => block.element)}</div>
    </article>)}
    <div className="resume-measurement" aria-hidden="true">
      <article className={pageClassName()} style={pageStyle} ref={measureRef}>
        {header}
        <div className={`resume-content layout-${layout}`}>{blocks.map(block => block.element)}</div>
      </article>
    </div>
  </div>;
}
