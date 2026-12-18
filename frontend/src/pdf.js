import { jsPDF } from 'jspdf';
import { dateRange, sortEducation } from './resumeDates';
import { pdfFileName } from './fileName';
import { contactItems, safeLink } from './contactLinks';
import { parseBold } from './richText';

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

export function createCVDocument(cv, accent, design = {}, template = 'modern', fileName = '') {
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
      breakIfNeeded();
      const x = (fullWidth || !twoColumns ? margin : margin + column * (columnWidth + gap)) + xOffset;
      const y = yPositions[column];
      doc.text(line, align === 'center' ? pageWidth / 2 : x, y, { align });
      if (linkUrl) {
        doc.link(x, y - size, Math.min(doc.getTextWidth(line), Math.max(width, 60)), size + 2, { url: linkUrl });
      }
      yPositions[column] += size + gapAfter;
    }
  }

  function breakIfNeeded() {
    if (yPositions[column] <= pageHeight - margin) return;
    if (twoColumns && column === 0) {
      column = 1;
      yPositions[column] = Math.max(yPositions[column], 56);
    } else {
      doc.addPage();
      column = 0;
      yPositions = [56, 56];
    }
  }

  // Wrap text that may contain **bold** parts. Returns lines of words; each word is a list of
  // { text, bold } runs that must stay together (e.g. "**React**.js").
  function richLines(text, size, width) {
    const measure = (value, bold) => { doc.setFont(font, bold ? 'bold' : 'normal'); doc.setFontSize(size); return doc.getTextWidth(value); };
    const space = measure(' ', false);
    const lines = [];
    String(text || '').split(/\r?\n/).forEach(paragraph => {
      const words = [];
      let glue = false;
      parseBold(paragraph).forEach(segment => {
        segment.text.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { glue = false; return; }
          const run = { text: part, bold: segment.bold, width: measure(part, segment.bold) };
          if (glue && words.length) words[words.length - 1].push(run);
          else words.push([run]);
          glue = true;
        });
      });
      let line = [];
      let lineWidth = 0;
      words.forEach(word => {
        const wordWidth = word.reduce((sum, run) => sum + run.width, 0);
        const needed = line.length ? lineWidth + space + wordWidth : wordWidth;
        if (line.length && needed > width) { lines.push(line); line = [word]; lineWidth = wordWidth; }
        else { line.push(word); lineWidth = needed; }
      });
      lines.push(line);
    });
    return { lines, space };
  }

  // Draws one wrapped line, merging neighbouring words of the same style into a single
  // string so PDF text extraction (and ATS parsers) read normal sentences.
  function drawRichLine(line, x, y, size) {
    const runs = [];
    line.forEach((word, wordIndex) => word.forEach((run, runIndex) => {
      const text = wordIndex > 0 && runIndex === 0 ? ` ${run.text}` : run.text;
      const last = runs[runs.length - 1];
      if (last && last.bold === run.bold) last.text += text;
      else runs.push({ text, bold: run.bold });
    }));
    let cursor = x;
    runs.forEach(run => {
      doc.setFont(font, run.bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      doc.text(run.text, cursor, y);
      cursor += doc.getTextWidth(run.text);
    });
  }

  // Body text with **bold** support; spacing matches add() (size + gap per line).
  function addRich(text, size = 9, color = '#30303a', gapAfter = lineGap) {
    if (!String(text || '').trim()) return;
    const width = twoColumns ? columnWidth : pageWidth - margin * 2;
    const { lines, space } = richLines(text, size, Math.max(width, 60));
    doc.setTextColor(color);
    lines.forEach(line => {
      breakIfNeeded();
      const x = twoColumns ? margin + column * (columnWidth + gap) : margin;
      drawRichLine(line, x, yPositions[column], size, space);
      yPositions[column] += size + gapAfter;
    });
  }

  // Bullet with a hanging indent. Leading and spacing match the preview (9pt text, 13pt lines, 2pt apart).
  function addBullet(text) {
    if (!String(text || '').trim()) return;
    const size = 9;
    const leading = 13;
    const indent = 13;
    const width = (twoColumns ? columnWidth : pageWidth - margin * 2) - indent;
    doc.setTextColor('#30303a');
    const { lines, space } = richLines(String(text).trim(), size, Math.max(width, 60));
    lines.forEach((line, index) => {
      breakIfNeeded();
      const x = twoColumns ? margin + column * (columnWidth + gap) : margin;
      if (index === 0) { doc.setFont(font, 'normal'); doc.setFontSize(size); doc.text('\u2022', x + 3, yPositions[column]); }
      drawRichLine(line, x + indent, yPositions[column], size, space);
      yPositions[column] += leading;
    });
    yPositions[column] += 2;
  }

  function addContacts() {
    const items = contactItems(personal).map(item => ({ text: item.text, url: item.href }));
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
        // Generous tap area (text is 8pt) so links are easy to hit on a phone.
        if (item.url) doc.link(x - 1, y - 9, item.width + 2, 13, { url: item.url });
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
    addRich(cv.summary, 9, '#30303a', lineGap);
  }
  if (cv.experience?.length) {
    section('Experience');
    cv.experience.forEach(item => {
      if (!item.role && !item.company) return;
      add(item.role, 10, true, '#252536', 3);
      add([item.company, item.location, dateRange(item, 'experience')].filter(Boolean).join(' | '), 8, false, '#666677', 5);
      item.bullets?.filter(bullet => String(bullet).trim()).forEach(addBullet);
      yPositions[column] += 4;
    });
  }
  if (cv.education?.length) {
    section('Education');
    sortEducation(cv.education).forEach(item => {
      if (!item.degree && !item.school) return;
      add(item.degree, 10, true, '#252536', 3);
      add([item.school, item.location, dateRange(item, 'education')].filter(Boolean).join(' | '), 8, false, '#666677', 4);
      if (item.details) addRich(item.details, 9, '#30303a', lineGap);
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
      addRich(item.description, 9);
    });
  }
  if (cv.skills?.length) {
    section('Skills');
    add(cv.skills.join('  ·  '), 9);
  }
  if (cv.certifications?.length) {
    section('Certifications');
    cv.certifications.forEach(addBullet);
  }
  if (cv.languages?.length) {
    section('Languages');
    add(cv.languages.join(' · '), 9);
  }
  if (cv.importedResumeText) {
    section('Imported resume text');
    addRich(cv.importedResumeText, 9);
  }

  const filename = pdfFileName(fileName, personal.fullName);
  return { doc, filename };
}

export function downloadCV(cv, accent, design = {}, template = 'modern', fileName = '') {
  const { doc, filename } = createCVDocument(cv, accent, design, template, fileName);
  doc.save(filename);
}
