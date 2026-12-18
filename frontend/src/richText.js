// Minimal bold formatting for resume text: Ctrl+B wraps the selection in **…**,
// and the preview and PDF render those parts in bold.

// "Built **React** apps" -> [{ text: 'Built ', bold: false }, { text: 'React', bold: true }, { text: ' apps', bold: false }]
// An unmatched ** is dropped so stray markers never show up on the resume.
export function parseBold(value) {
  const text = String(value || '');
  const segments = [];
  const pattern = /\*\*([^*]+?)\*\*/g;
  let last = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (match.index > last) segments.push({ text: text.slice(last, match.index), bold: false });
    segments.push({ text: match[1], bold: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), bold: false });
  return segments.map(segment => ({ ...segment, text: segment.text.replace(/\*\*/g, '') })).filter(segment => segment.text);
}

// Text without formatting markers, for places that need plain text.
export const stripBold = value => parseBold(value).map(segment => segment.text).join('');

// Toggle **…** around the selection. Returns the new value and the selection to restore.
export function toggleBold(value, start, end) {
  const text = String(value || '');
  const before = text.slice(0, start);
  const selected = text.slice(start, end);
  const after = text.slice(end);
  // Already wrapped just outside the selection: unwrap.
  if (before.endsWith('**') && after.startsWith('**')) {
    return { value: before.slice(0, -2) + selected + after.slice(2), start: start - 2, end: end - 2 };
  }
  // Selection itself includes the markers: unwrap.
  if (selected.length >= 4 && selected.startsWith('**') && selected.endsWith('**')) {
    const inner = selected.slice(2, -2);
    return { value: before + inner + after, start, end: start + inner.length };
  }
  // Keep surrounding spaces outside the markers ("**word** " not "**word **").
  const lead = selected.match(/^\s*/)[0];
  const trail = selected.slice(lead.length).match(/\s*$/)[0];
  const core = selected.slice(lead.length, selected.length - trail.length);
  const wrapped = `${lead}**${core}**${trail}`;
  const coreStart = start + lead.length + 2;
  return { value: before + wrapped + after, start: coreStart, end: coreStart + core.length };
}

// onKeyDown handler for a textarea/input: Ctrl+B (Cmd+B on Mac) toggles bold, then calls setValue.
export function boldShortcut(setValue) {
  return event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'b') return;
    event.preventDefault();
    const field = event.currentTarget;
    const next = toggleBold(field.value, field.selectionStart, field.selectionEnd);
    setValue(next.value);
    requestAnimationFrame(() => field.setSelectionRange(next.start, next.end));
  };
}
