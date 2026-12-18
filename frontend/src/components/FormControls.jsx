import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { currentMonth, formatMonth } from '../resumeDates';
import './FormControls.css';

const fold = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Best matches first: whole name starts with the query, then a word starts with it, then it appears anywhere.
function rankOptions(options, query, limit) {
  const q = fold(query);
  if (!q) return [];
  const scored = [];
  for (const option of options) {
    const text = fold(option);
    let score = -1;
    if (text.startsWith(q)) score = 0;
    else if (` ${text}`.includes(` ${q}`)) score = 1;
    else if (text.includes(q)) score = 2;
    else if (q.includes(' ') && q.split(' ').every(part => ` ${text}`.includes(` ${part}`))) score = 3;
    if (score >= 0) scored.push([score, option.length, option]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map(item => item[2]);
}

function Highlight({ text, query }) {
  const q = String(query || '').trim();
  const index = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (index < 0) return text;
  return <>{text.slice(0, index)}<mark>{text.slice(index, index + q.length)}</mark>{text.slice(index + q.length)}</>;
}

/** Text input with a suggestion list. Any typed value is kept, so custom names always work. */
export function Autocomplete({ value, onChange, options = [], placeholder, onBlur, invalid = false, limit = 8, customLabel = 'Use', ...inputProps }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef(null);
  const matches = useMemo(() => rankOptions(options, value, limit), [options, value, limit]);
  const typed = String(value || '').trim();
  const exact = matches.some(option => option.toLowerCase() === typed.toLowerCase());
  const items = typed && !exact ? [...matches, { custom: typed }] : matches;
  const showList = open && typed.length > 0 && items.length > 0 && !(items.length === 1 && exact);

  useEffect(() => { setActive(-1); }, [value]);
  useEffect(() => {
    if (active < 0 || !listRef.current) return;
    listRef.current.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function choose(item) {
    onChange(typeof item === 'string' ? item : item.custom);
    setOpen(false);
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive(current => (current + 1) % Math.max(items.length, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive(current => (current <= 0 ? items.length - 1 : current - 1));
    } else if (event.key === 'Enter' && showList && active >= 0) {
      event.preventDefault();
      choose(items[active]);
    } else if (event.key === 'Escape' && showList) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return <div className="ej-combobox">
    <input
      {...inputProps}
      value={value}
      placeholder={placeholder}
      autoComplete="off"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={showList}
      aria-controls={listId}
      aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
      aria-invalid={invalid || undefined}
      onChange={event => { onChange(event.target.value); setOpen(true); }}
      onFocus={() => setOpen(true)}
      onBlur={event => { setOpen(false); onBlur?.(event); }}
      onKeyDown={onKeyDown}
    />
    {showList && <ul className="ej-combobox-list" role="listbox" id={listId} ref={listRef}>
      {items.map((item, index) => <li
        key={typeof item === 'string' ? item : `custom-${item.custom}`}
        id={`${listId}-${index}`}
        role="option"
        aria-selected={index === active}
        className={`${index === active ? 'active' : ''} ${typeof item === 'string' ? '' : 'custom'}`}
        onMouseDown={event => event.preventDefault()}
        onMouseEnter={() => setActive(index)}
        onClick={() => choose(item)}
      >
        {typeof item === 'string' ? <Highlight text={item} query={typed}/> : <>{customLabel} “<strong>{item.custom}</strong>”</>}
      </li>)}
    </ul>}
  </div>;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Month-year picker that stores "YYYY-MM", the same format as <input type="month">. */
export function MonthPicker({ value, onChange, disabled = false, placeholder = 'Select month', invalid = false, ariaLabel, minYear = 1960, maxYear = new Date().getFullYear() + 10, onBlur }) {
  const popoverId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const gridRef = useRef(null);
  const today = currentMonth();
  const selectedYear = value ? Number(value.slice(0, 4)) : Number(today.slice(0, 4));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('months');
  const [year, setYear] = useState(selectedYear);
  const [focusIndex, setFocusIndex] = useState(0);
  const moveFocus = useRef(false); // only pull focus into the grid on open or keyboard moves

  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (!rootRef.current?.contains(event.target)) { setOpen(false); onBlur?.(); } };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open, onBlur]);

  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector('[tabindex="0"]')?.focus();
  }, [open, view, focusIndex, year]);

  function toggle() {
    if (disabled) return;
    if (!open) {
      setYear(selectedYear);
      setView('months');
      setFocusIndex(value ? Number(value.slice(5, 7)) - 1 : Number(today.slice(5, 7)) - 1);
      moveFocus.current = true;
    }
    setOpen(!open);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
    onBlur?.();
  }

  function pick(month) {
    onChange(`${year}-${String(month + 1).padStart(2, '0')}`);
    close();
  }

  const yearPageStart = year - (year % 12);
  const yearsOnPage = Array.from({ length: 12 }, (_, index) => yearPageStart + index);

  function onGridKey(event) {
    const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };
    if (event.key in moves) {
      event.preventDefault();
      moveFocus.current = true;
      const next = focusIndex + moves[event.key];
      if (view === 'months') {
        if (next < 0) { setYear(y => Math.max(minYear, y - 1)); setFocusIndex(next + 12); }
        else if (next > 11) { setYear(y => Math.min(maxYear, y + 1)); setFocusIndex(next - 12); }
        else setFocusIndex(next);
      } else {
        if (next < 0) { setYear(y => y - 12); setFocusIndex(next + 12); }
        else if (next > 11) { setYear(y => y + 12); setFocusIndex(next - 12); }
        else setFocusIndex(next);
      }
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      const step = (event.key === 'PageUp' ? -1 : 1) * (view === 'months' ? 1 : 12);
      setYear(y => Math.min(maxYear, Math.max(minYear, y + step)));
      moveFocus.current = true;
    }
  }

  function shiftYear(step) {
    setYear(y => Math.min(maxYear, Math.max(minYear, y + step * (view === 'months' ? 1 : 12))));
  }

  return <div className={`ej-month-picker ${open ? 'open' : ''}`} ref={rootRef}>
    <button
      type="button"
      ref={triggerRef}
      className={`ej-month-trigger ${value ? '' : 'empty'} ${invalid ? 'invalid' : ''}`}
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? popoverId : undefined}
      aria-label={ariaLabel ? `${ariaLabel}: ${value ? formatMonth(value) : 'not set'}` : undefined}
      aria-invalid={invalid || undefined}
      onClick={toggle}
    >
      <CalendarDays size={16} aria-hidden="true"/>
      <span>{value ? formatMonth(value) : placeholder}</span>
    </button>
    {value && !disabled && <button type="button" className="ej-month-clear" aria-label="Clear date" onClick={() => { onChange(''); onBlur?.(); }}><X size={14}/></button>}
    {open && <div className="ej-month-popover" role="dialog" aria-modal="false" aria-label={ariaLabel ? `Choose ${ariaLabel.toLowerCase()}` : 'Choose month and year'} id={popoverId} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); close(); } }}>
      <div className="ej-month-head">
        <button type="button" className="ej-month-nav" aria-label={view === 'months' ? 'Previous year' : 'Previous years'} disabled={view === 'months' ? year <= minYear : yearPageStart <= minYear} onClick={() => shiftYear(-1)}><ChevronLeft size={16}/></button>
        <button type="button" className="ej-month-year" aria-label={view === 'months' ? `${year}, choose a different year` : 'Back to months'} onClick={() => { moveFocus.current = true; setView(view === 'months' ? 'years' : 'months'); setFocusIndex(view === 'months' ? year - yearPageStart : 0); }}>
          {view === 'months' ? year : `${yearsOnPage[0]} – ${yearsOnPage[11]}`}
        </button>
        <button type="button" className="ej-month-nav" aria-label={view === 'months' ? 'Next year' : 'Next years'} disabled={view === 'months' ? year >= maxYear : yearPageStart + 11 >= maxYear} onClick={() => shiftYear(1)}><ChevronRight size={16}/></button>
      </div>
      <div className="ej-month-grid" ref={gridRef} onKeyDown={onGridKey}>
        {view === 'months'
          ? MONTH_NAMES.map((name, index) => {
            const key = `${year}-${String(index + 1).padStart(2, '0')}`;
            return <button type="button" key={name} tabIndex={index === focusIndex ? 0 : -1}
              className={`${key === value ? 'selected' : ''} ${key === today ? 'current' : ''}`}
              aria-pressed={key === value} aria-label={formatMonth(key)}
              onClick={() => pick(index)}>{name}</button>;
          })
          : yearsOnPage.map((item, index) => <button type="button" key={item} tabIndex={index === focusIndex ? 0 : -1}
            disabled={item < minYear || item > maxYear}
            className={`${item === selectedYear && value ? 'selected' : ''} ${String(item) === today.slice(0, 4) ? 'current' : ''}`}
            onClick={() => { moveFocus.current = true; setYear(item); setView('months'); setFocusIndex(value ? Number(value.slice(5, 7)) - 1 : 0); }}>{item}</button>)}
      </div>
      <div className="ej-month-foot">
        <button type="button" onClick={() => { onChange(''); close(); }}>Clear</button>
        <button type="button" onClick={() => { onChange(today); close(); }}>This month</button>
      </div>
    </div>}
  </div>;
}
