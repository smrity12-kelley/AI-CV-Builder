import { jsPDF } from 'jspdf';

const templateStyles = {
  executive: { headerAlign: 'center', headerRule: 'double' },
  classic: { titleFont: 'times' },
  minimal: { headerRule: 'none', sectionRule: 'none' },
  creative: { headerBar: true },
  technical: { headerBackground: [247, 247, 250] },
  compact: { compact: true },
  academic: { headerAlign: 'center' },
  professional: { headerRule: 'thin' },
  dublin: { nameAccent: true },
  fresher: { headerRule: 'thin', nameAccent: true },
  software: { headerBar: true },
  'data-analyst': { headerBackground: [245, 247, 250] },
  ats: { headerRule: 'thin', sectionRule: 'ats' }
};

function safeLink(value, kind) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (kind === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? `mailto:${text}` : null;
  if (kind === 'phone') {
    const phone = text.replace(/[^\d+]/g, '');
    return /\d/.test(phone) ? `tel:${phone}` : null;
  }
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export function createCVDocument(cv, accent, design = {}, template = 'modern') {
  const style = templateStyles[template] || {};
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = design.spacing === 'compact' || style.compact ? 34 : design.spacing === 'relaxed' ? 54 : 44;
  const lineGap = design.spacing === 'compact' ? 3 : design.spacing === 'relaxed' ? 7 : 5;
  const twoColumns = design.layout === 'two-column';
  const gap = twoColumns ? 22 : 0;
  const columnWidth = (pageWidth - margin * 2 - gap) / (twoColumns ? 2 : 1);
  const font = design.font?.includes('monospace') ? 'courier' : design.font?.includes('serif') ? 'times' : 'helvetica';
  const personal = cv.personal || {};
  let column = 0;
  let lastColumn = 1;
  let yPositions = [56, 56];

  function add(text, size = 10, bold = false, color = '#252536', gapAfter = lineGap, fullWidth = false, align = 'left', xOffset = 0, linkUrl = null) {
    if (!String(text || '').trim()) return;
    const width = (fullWidth || !twoColumns ? pageWidth - margin * 2 : columnWidth) - xOffset;
    doc.setFont(style.titleFont && size === 23 ? style.titleFont : font, bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color);
    const lines = doc.splitTextToSize(String(text || ''), Math.max(width, 60));
    for (const line of lines) {
      if (yPositions[column] > pageHeight - margin) {
        if (twoColumns && column === 0) {
          column = 1;
          yPositions[column] = Math.max(yPositions[column], 56);
        } else {
          doc.addPage();
          column = 0;
          yPositions = [56, 56];
        }
      }
      const x = (fullWidth || !twoColumns ? margin : margin + column * (columnWidth + gap)) + xOffset;
      const y = yPositions[column];
      doc.text(line, align === 'center' ? pageWidth / 2 : x, y, { align });
      if (linkUrl) {
        doc.link(x, y - size, Math.min(doc.getTextWidth(line), Math.max(width, 60)), size + 2, { url: linkUrl });
      }
      yPositions[column] += size + gapAfter;
    }
  }

  function addContacts() {
    const items = [
      ['email', personal.email],
      ['phone', personal.phone],
      ['text', personal.location],
      ['url', personal.linkedin],
      ['url', personal.github],
      ['url', personal.website]
    ].filter(([, value]) => String(value || '').trim()).map(([kind, value]) => ({
      text: String(value).trim(),
      url: kind === 'text' ? null : safeLink(value, kind)
    }));
    if (!items.length) return;

    doc.setFont(font, 'normal');
    doc.setFontSize(8);
    doc.setTextColor('#666677');
    const separator = '  |  ';
    const maxWidth = pageWidth - margin * 2 - (style.headerBar ? 15 : 0);
    const rows = [];
    let row = { items: [], width: 0 };
    for (const item of items) {
      const parts = doc.splitTextToSize(item.text, maxWidth);
      if (parts.length > 1) {
        if (row.items.length) {
          rows.push(row);
          row = { items: [], width: 0 };
        }
        parts.forEach(text => {
          const width = doc.getTextWidth(text);
          rows.push({ items: [{ ...item, text, width, spacing: 0 }], width });
        });
        continue;
      }
      const itemWidth = doc.getTextWidth(item.text);
      const separatorWidth = row.items.length ? doc.getTextWidth(separator) : 0;
      if (row.items.length && row.width + separatorWidth + itemWidth > maxWidth) {
        rows.push(row);
        row = { items: [], width: 0 };
      }
      const spacing = row.items.length ? doc.getTextWidth(separator) : 0;
      row.items.push({ ...item, width: itemWidth, spacing });
      row.width += spacing + itemWidth;
    }
    if (row.items.length) rows.push(row);

    let y = yPositions[0];
    for (const contactRow of rows) {
      let x = style.headerAlign === 'center'
        ? (pageWidth - contactRow.width) / 2
        : margin + (style.headerBar ? 15 : 0);
      for (const item of contactRow.items) {
        if (item.spacing) {
          doc.text(separator, x, y);
          x += item.spacing;
        }
        doc.text(item.text, x, y);
        if (item.url) doc.link(x, y - 8, item.width, 10, { url: item.url });
        x += item.width;
      }
      y += 13;
    }
    yPositions[0] = y + 3;
  }

  function section(name) {
    if (twoColumns) {
      const difference = Math.abs(yPositions[0] - yPositions[1]);
      column = difference < 18 ? 1 - lastColumn : yPositions[0] < yPositions[1] ? 0 : 1;
      lastColumn = column;
    } else {
      column = 0;
    }
    yPositions[column] += 7;
    const sectionColor = style.sectionRule === 'ats' ? '#24242b' : accent;
    add(name.toUpperCase(), 10, true, sectionColor, 7);
    const x = twoColumns ? margin + column * (columnWidth + gap) : margin;
    const width = twoColumns ? columnWidth : pageWidth - margin * 2;
    if (style.sectionRule !== 'none') {
      doc.setDrawColor(style.sectionRule === 'ats' ? '#d6d6d6' : '#e9e8ef');
      doc.setLineWidth(0.6);
      doc.line(x, yPositions[column] - 3, x + width, yPositions[column] - 3);
    }
    yPositions[column] += 5;
  }

  if (style.headerBackground) {
    doc.setFillColor(...style.headerBackground);
    doc.rect(margin, 40, pageWidth - margin * 2, 90, 'F');
  }
  const headerAlign = style.headerAlign || 'left';
  const headerIndent = style.headerBar ? 15 : 0;
  add(personal.fullName || 'Your Name', 23, true, style.nameAccent ? accent : '#292938', 4, true, headerAlign, headerIndent);
  add(personal.headline, 12, true, accent, 6, true, headerAlign, headerIndent);
  addContacts();
  const headerBottom = yPositions[0] - 3;
  if (style.headerBar) {
    doc.setDrawColor(accent);
    doc.setLineWidth(3.5);
    doc.line(margin, 45, margin, headerBottom);
  }
  if (style.headerRule !== 'none') {
    doc.setDrawColor(accent);
    doc.setLineWidth(style.headerRule === 'double' ? 1 : style.headerRule === 'thin' ? 0.7 : 1.5);
    doc.line(margin, headerBottom, pageWidth - margin, headerBottom);
    if (style.headerRule === 'double') {
      doc.line(margin, headerBottom + 3, pageWidth - margin, headerBottom + 3);
    }
  }
  yPositions[0] += 10;
  if (twoColumns) yPositions = [Math.max(yPositions[0], yPositions[1]), Math.max(yPositions[0], yPositions[1])];

  if (cv.summary) {
    section('Professional Summary');
    add(cv.summary, 9, false, '#30303a', lineGap);
  }
  if (cv.experience?.length) {
    section('Experience');
    cv.experience.forEach(item => {
      if (!item.role && !item.company) return;
      add(item.role, 10, true, '#252536', 3);
      add([item.company, item.location, [item.startDate, item.current ? 'Present' : item.endDate].filter(Boolean).join(' – ')].filter(Boolean).join(' | '), 8, false, '#666677', 4);
      item.bullets?.filter(Boolean).forEach(bullet => add(`- ${bullet}`, 9, false, '#30303a', lineGap));
      yPositions[column] += 4;
    });
  }
  if (cv.education?.length) {
    section('Education');
    cv.education.forEach(item => {
      if (!item.degree && !item.school) return;
      add(item.degree, 10, true, '#252536', 3);
      add([item.school, item.location, [item.startDate, item.endDate].filter(Boolean).join(' – ')].filter(Boolean).join(' | '), 8, false, '#666677', 4);
      if (item.details) add(item.details, 9, false, '#30303a', lineGap);
    });
  }
  if (cv.projects?.length) {
    section('Projects');
    cv.projects.forEach(item => {
      if (!item.name && !item.description) return;
      add(item.name, 10, true);
      if (item.link) {
        const url = safeLink(item.link, 'url');
        add(item.link, 8, false, accent, lineGap, false, 'left', 0, url);
      }
      add(item.description, 9);
    });
  }
  if (cv.skills?.length) {
    section('Skills');
    add(cv.skills.join('  ·  '), 9);
  }
  if (cv.certifications?.length) {
    section('Certifications');
    cv.certifications.forEach(item => add(`- ${item}`, 9));
  }
  if (cv.languages?.length) {
    section('Languages');
    add(cv.languages.join(' · '), 9);
  }
  if (cv.importedResumeText) {
    section('Imported resume text');
    add(cv.importedResumeText, 9);
  }

  const filename = `${(personal.fullName || 'my').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-cv.pdf`;
  return { doc, filename };
}

export function downloadCV(cv, accent, design = {}, template = 'modern') {
  const { doc, filename } = createCVDocument(cv, accent, design, template);
  doc.save(filename);
}
