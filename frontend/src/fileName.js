// One set of file-name rules for the save dialog, the dashboard rename and the PDF download.

export const FORBIDDEN_FILENAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]/;
const FORBIDDEN_GLOBAL = new RegExp(FORBIDDEN_FILENAME_CHARS.source, 'g');
export const MAX_FILENAME_LENGTH = 120;

// Placeholder titles that should be replaced by a name-based suggestion.
const GENERIC_TITLES = new Set(['', 'untitled cv', 'my cv', 'untitled resume', 'my resume']);

// "Smriti Mishra" -> "Smriti_Mishra_Resume"
export function suggestedFileName(fullName) {
  const parts = String(fullName || '').replace(FORBIDDEN_GLOBAL, ' ').trim().split(/\s+/).filter(Boolean);
  return `${parts.length ? parts.join('_') : 'My'}_Resume`;
}

export function initialFileName(title, fullName) {
  const current = String(title || '').trim();
  return GENERIC_TITLES.has(current.toLowerCase()) ? suggestedFileName(fullName) : current.replace(/\.pdf$/i, '');
}

// Returns an error message, or '' when the name is usable.
export function validateFileName(value) {
  const name = String(value || '').trim();
  if (!name) return 'Enter a file name.';
  if (FORBIDDEN_FILENAME_CHARS.test(name)) return 'Remove special characters: / \\ : * ? " < > |';
  if (/^\.+$/.test(name)) return 'Enter a file name with letters or numbers.';
  if (name.length > MAX_FILENAME_LENGTH) return `Keep the file name under ${MAX_FILENAME_LENGTH} characters.`;
  return '';
}

// Safe download name: always ends in .pdf and never contains forbidden characters.
export function pdfFileName(name, fullName = '') {
  const base = String(name || '').replace(/\.pdf$/i, '').replace(FORBIDDEN_GLOBAL, '').trim();
  return `${base || suggestedFileName(fullName)}.pdf`;
}
