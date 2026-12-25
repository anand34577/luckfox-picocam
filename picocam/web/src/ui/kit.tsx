import { ComponentChildren, render } from 'preact';
import { useCallback, useEffect, useId, useRef, useState } from 'preact/hooks';
import { api } from '../api';
import { Icon } from './icons';

// ---------------------------------------------------------------- layout

export function Card(p: { title?: ComponentChildren; hint?: ComponentChildren; actions?: ComponentChildren; children?: ComponentChildren; tight?: boolean; class?: string }) {
  return (
    <div class={'card ' + (p.class || '')}>
      {(p.title || p.actions) && (
        <div class="card-h">
          <h3>{p.title}</h3>
          {p.hint && <span class="hint">{p.hint}</span>}
          <span class="grow" />
          {p.actions}
        </div>
      )}
      <div class={'card-b' + (p.tight ? ' tight' : '')}>{p.children}</div>
    </div>
  );
}

const CONTROLS = 'input, select, textarea, .seg, .chips';

export function Field(p: { label: ComponentChildren; help?: ComponentChildren; children: ComponentChildren; class?: string }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  // whatever control sits inside gets the label's text as its name (screen readers, voice control)
  useEffect(() => {
    box.current?.querySelectorAll(CONTROLS).forEach((el) => {
      if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) return;
      el.setAttribute('aria-labelledby', id);
      if (p.help) el.setAttribute('aria-describedby', id + 'h');
    });
  });
  return (
    <div class={'field ' + (p.class || '')} ref={box}>
      <label id={id} onClick={() => box.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()}>{p.label}</label>
      {p.children}
      {p.help && <div class="help" id={id + 'h'}>{p.help}</div>}
    </div>
  );
}

export function Stat(p: { k: ComponentChildren; v: ComponentChildren; unit?: string; pct?: number; icon?: string }) {
  const lvl = p.pct === undefined ? '' : p.pct > 90 ? 'bad' : p.pct > 75 ? 'warn' : '';
  return (
    <div class="card stat">
      <div class="k">
        {p.icon && <Icon n={p.icon} s={14} />}
        {p.k}
      </div>
      <div class="v">
        {p.v}
        {p.unit && <small>{p.unit}</small>}
      </div>
      {p.pct !== undefined && (
        <div class={'bar ' + lvl}>
          <i style={{ width: `${Math.max(0, Math.min(100, p.pct))}%` }} />
        </div>
      )}
    </div>
  );
}

export function Empty(p: { icon?: string; children: ComponentChildren }) {
  return (
    <div class="empty">
      <Icon n={p.icon || 'info'} s={34} w={1.4} />
      <div>{p.children}</div>
    </div>
  );
}

export function Callout(p: { kind?: 'warn' | 'bad' | 'ok'; children: ComponentChildren; icon?: string }) {
  return (
    <div class={'callout ' + (p.kind || '')}>
      <Icon n={p.icon || (p.kind === 'ok' ? 'check' : p.kind ? 'warn' : 'info')} s={17} />
      <div>{p.children}</div>
    </div>
  );
}

// ---------------------------------------------------------------- inputs

export function Input(p: { value: any; onInput: (v: string) => void; type?: string; placeholder?: string; disabled?: boolean; unit?: string; min?: number; max?: number; step?: number; mono?: boolean; name?: string; auto?: string; label?: string; onBlur?: (el: HTMLInputElement) => void }) {
  const el = (
    <input name={p.name} autocomplete={p.auto as any} aria-label={p.label} class={'input' + (p.mono ? ' mono' : '')} type={p.type || 'text'} value={p.value ?? ''} placeholder={p.placeholder} disabled={p.disabled}
      min={p.min} max={p.max} step={p.step} onInput={(e) => p.onInput((e.target as HTMLInputElement).value)}
      onBlur={p.onBlur && ((e) => p.onBlur!(e.target as HTMLInputElement))} />
  );
  return p.unit ? <div class="unit">{el}<span>{p.unit}</span></div> : el;
}

export function Num(p: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; disabled?: boolean }) {
  return <Input type="number" value={p.value} min={p.min} max={p.max} step={p.step} unit={p.unit} disabled={p.disabled}
    onInput={(v) => v !== '' && !isNaN(+v) && p.onChange(+v)}
    onBlur={(el) => {
      // on the way out: an empty box shows the current value again, a value outside the limits goes to the nearest one
      const v = el.value === '' || isNaN(+el.value) ? p.value : Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, +el.value));
      if (v !== p.value) p.onChange(v);
      el.value = String(v ?? '');
    }} />;
}

export function Select(p: { value: any; onChange: (v: string) => void; options: (string | [string, string])[]; disabled?: boolean; label?: string }) {
  return (
    <select class="input" aria-label={p.label} value={p.value} disabled={p.disabled} onChange={(e) => p.onChange((e.target as HTMLSelectElement).value)}>
      {p.options.map((o) => (Array.isArray(o) ? <option value={o[0]}>{o[1]}</option> : <option value={o}>{o}</option>))}
    </select>
  );
}

export function Slider(p: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; disabled?: boolean }) {
  const min = p.min ?? 0, max = p.max ?? 100;
  const pct = ((p.value - min) / (max - min)) * 100;
  return (
    <div class="slider">
      <input type="range" min={min} max={max} step={p.step ?? 1} value={p.value} disabled={p.disabled} style={{ '--p': `${pct}%` } as any}
        onInput={(e) => p.onChange(+(e.target as HTMLInputElement).value)} />
      <span class="val">{p.value}{p.unit || ''}</span>
    </div>
  );
}

export function Switch(p: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string; labelledby?: string; describedby?: string }) {
  return (
    <label class="switch">
      <input type="checkbox" role="switch" aria-label={p.label} aria-labelledby={p.labelledby} aria-describedby={p.describedby} checked={!!p.checked} disabled={p.disabled} onChange={(e) => p.onChange((e.target as HTMLInputElement).checked)} />
      <i />
    </label>
  );
}

export function ToggleRow(p: { title: ComponentChildren; desc?: ComponentChildren; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div class="toggle-row">
      <div>
        <div class="t" id={id}>{p.title}</div>
        {p.desc && <div class="d" id={id + 'd'}>{p.desc}</div>}
      </div>
      <Switch checked={p.checked} onChange={p.onChange} disabled={p.disabled} labelledby={id} describedby={p.desc ? id + 'd' : undefined} />
    </div>
  );
}

export function Seg(p: { value: string; onChange: (v: string) => void; options: (string | [string, string])[]; disabled?: boolean }) {
  return (
    <div class="seg" role="group">
      {p.options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return (
          <button type="button" aria-pressed={p.value === v} class={p.value === v ? 'on' : ''} disabled={p.disabled} onClick={() => p.onChange(v)}>{l}</button>
        );
      })}
    </div>
  );
}

export function Chips(p: { all: string[]; value: string[]; onChange: (v: string[]) => void; empty?: string; names?: Record<string, string> }) {
  const toggle = (c: string) => p.onChange(p.value.includes(c) ? p.value.filter((x) => x !== c) : [...p.value, c]);
  return (
    <div class="chips" role="group">
      {p.all.map((c) => (
        <button type="button" aria-pressed={p.value.includes(c)} class={'chip' + (p.value.includes(c) ? ' on' : '')} onClick={() => toggle(c)}>{p.names?.[c] || c.replace(/_/g, ' ')}</button>
      ))}
      {!p.all.length && <span class="dim small">{p.empty || 'none'}</span>}
    </div>
  );
}

export function Tabs(p: { value: string; onChange: (v: string) => void; tabs: [string, string][] }) {
  return (
    <div class="tabs" role="tablist">
      {p.tabs.map(([v, l]) => (
        <button type="button" role="tab" aria-selected={p.value === v} class={p.value === v ? 'on' : ''} onClick={async () => {
          if (v !== p.value && (await confirmLeave())) p.onChange(v);
        }}>{l}</button>
      ))}
    </div>
  );
}

// buttons that show only an icon still need a name
const ICON_NAME: Record<string, string> = { trash: 'Delete', x: 'Close', refresh: 'Refresh', plus: 'Add', copy: 'Copy', download: 'Download', upload: 'Upload', check: 'Confirm' };

export function Btn(p: { children?: ComponentChildren; onClick?: () => any; kind?: string; icon?: string; disabled?: boolean; title?: string; type?: string; sm?: boolean; label?: string }) {
  const [busy, setBusy] = useState(false);
  const click = async () => {
    if (!p.onClick) return;
    const r = p.onClick();
    if (r && typeof r.then === 'function') {
      setBusy(true);
      try {
        await r;
      } catch (e: any) {
        toast(e?.message || 'That did not work', 'err');  // no action may fail in silence
      } finally {
        setBusy(false);
      }
    }
  };
  return (
    <button type={(p.type as any) || 'button'} class={`btn ${p.kind || ''} ${p.sm ? 'sm' : ''} ${!p.children ? 'icon' : ''}`} disabled={p.disabled || busy} title={p.title || (!p.children ? p.label || ICON_NAME[p.icon || ''] : undefined)}
      aria-label={p.label || (!p.children ? p.title || ICON_NAME[p.icon || ''] : undefined)} aria-busy={busy || undefined} onClick={click}>
      {busy ? <span class="spin" /> : p.icon && <Icon n={p.icon} s={p.sm ? 15 : 17} />}
      {p.children}
    </button>
  );
}

export function Badge(p: { kind?: string; children: ComponentChildren }) {
  return <span class={'badge ' + (p.kind || '')}>{p.children}</span>;
}

// the clipboard API exists only on HTTPS; the camera is usually opened over plain HTTP
async function copyText(text: string) {
  try {
    if (navigator.clipboard) return await navigator.clipboard.writeText(text), true;
  } catch {}
  const t = document.createElement('textarea');
  t.value = text;
  t.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(t);
  t.select();
  const ok = document.execCommand('copy');
  t.remove();
  return ok;
}

export function Copy(p: { text: string }) {
  return (
    <div class="copy">
      <span title={p.text}>{p.text}</span>
      <Btn sm kind="ghost" icon="copy" title="Copy" onClick={() => {
        copyText(p.text).then((ok) => (ok ? toast('Copied', 'ok') : toast('Copying is blocked by the browser: select the text and press Ctrl+C', 'err')));
      }} />
    </div>
  );
}

// ---------------------------------------------------------------- modal / confirm / toast

export function Modal(p: { title: ComponentChildren; onClose: () => void; children: ComponentChildren; footer?: ComponentChildren; wide?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(p.onClose);
  close.current = p.onClose;
  const touched = useRef(false);  // something was typed: a stray click beside the window must not throw it away
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = box.current!;
    // start in the first field; a plain question starts on its last button (the answer), a danger question on Cancel
    const first = el.querySelector<HTMLElement>('.modal-b input:not([type=hidden]):not([hidden]):not(:disabled), .modal-b select, .modal-b textarea');
    const foot = el.querySelectorAll<HTMLElement>('.modal-f button:not(:disabled)');
    (first || (el.querySelector('.modal-f .danger') ? foot[0] : foot[foot.length - 1]) || el).focus();
    const k = (e: KeyboardEvent) => {
      const open = document.querySelectorAll('.modal');
      if (open[open.length - 1] !== el) return;  // another window is on top of this one
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex="0"]')].filter((x) => !(x as any).disabled && x.offsetParent !== null);
      const last = f[f.length - 1], at = document.activeElement;
      if (e.shiftKey ? at === f[0] || !el.contains(at) : at === last || !el.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? last : f[0])?.focus();
      }
    };
    addEventListener('keydown', k);
    return () => {
      removeEventListener('keydown', k);
      before?.focus?.();
    };
  }, []);
  return (
    <div class="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && !touched.current && p.onClose()}>
      <div class={'modal' + (p.wide ? ' wide' : '')} ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        onInput={() => (touched.current = true)}>
        <div class="modal-h">
          <h3 id={id}>{p.title}</h3>
          <Btn sm kind="ghost" icon="x" onClick={p.onClose} />
        </div>
        <div class="modal-b">{p.children}</div>
        {p.footer && <div class="modal-f">{p.footer}</div>}
      </div>
    </div>
  );
}

export function confirmDialog(title: string, text: ComponentChildren, okText = 'Confirm', danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const done = (v: boolean) => {
      render(null, host);
      host.remove();
      resolve(v);
    };
    render(
      <Modal title={title} onClose={() => done(false)} footer={
        <>
          <Btn kind="ghost" onClick={() => done(false)}>Cancel</Btn>
          <Btn kind={danger ? 'danger solid' : 'primary'} onClick={() => done(true)}>{okText}</Btn>
        </>
      }>
        <div class="muted">{text}</div>
      </Modal>,
      host,
    );
  });
}

let toastHost: HTMLDivElement | null = null;
export function toast(msg: string, kind: '' | 'ok' | 'err' = '') {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toasts';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastHost);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  toastHost.appendChild(t);
  if (kind === 'err') t.setAttribute('role', 'alert');
  t.onclick = () => t.remove();
  setTimeout(() => t.remove(), kind === 'err' ? 9000 : 3500);
}

// ---------------------------------------------------------------- unsaved changes

// Every visible save bar counts as "something is not saved". Leaving the page or the tab asks first.
let unsaved = 0;
export const hasUnsaved = () => unsaved > 0;
export async function confirmLeave() {
  return !unsaved || confirmDialog('Leave without saving?', 'You changed settings on this page and have not saved them. They will be lost.', 'Leave without saving', true);
}
addEventListener('beforeunload', (e) => unsaved > 0 && e.preventDefault());

// ---------------------------------------------------------------- settings section hook

// Loads a settings section; edits stay local until save(). Returns [value, set, save, dirty, reload].
export function useSection<T = any>(section: string) {
  const [orig, setOrig] = useState<T | null>(null);
  const [val, setVal] = useState<T | null>(null);
  const load = useCallback(() => {
    api.get<T>(`/api/config/${section}`).then((v) => {
      setOrig(v);
      setVal(JSON.parse(JSON.stringify(v)));
    }, (e) => toast(e.message, 'err'));
  }, [section]);
  useEffect(load, [load]);
  const set = (patch: Partial<T> | ((v: T) => T)) =>
    setVal((cur) => (typeof patch === 'function' ? (patch as any)(cur) : { ...(cur as any), ...patch }));
  const save = async (replace = false) => {
    try {
      const r = replace ? await api.post<T>(`/api/config/${section}`, val) : await api.put<T>(`/api/config/${section}`, val);
      setOrig(r);
      setVal(JSON.parse(JSON.stringify(r)));
      toast('Saved', 'ok');
      return true;
    } catch (e: any) {
      toast(e.message, 'err');
      return false;
    }
  };
  const dirty = JSON.stringify(orig) !== JSON.stringify(val);
  return { val, set, save, dirty, reload: load, setVal };
}

// immutable nested update: upd(obj, 'a.b.c', v)
export function upd<T>(obj: T, path: string, v: any): T {
  const keys = path.split('.');
  const root: any = Array.isArray(obj) ? [...(obj as any)] : { ...(obj as any) };
  let cur = root;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    cur[k] = Array.isArray(cur[k]) ? [...cur[k]] : { ...(cur[k] || {}) };
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = v;
  return root;
}

export function SaveBar(p: { dirty: boolean; onSave: () => any; onReset: () => void; note?: string }) {
  useEffect(() => {
    if (!p.dirty) return;
    unsaved++;
    return () => {
      unsaved--;
    };
  }, [p.dirty]);
  if (!p.dirty) return null;
  return (
    <div class="card savebar" role="region" aria-label="Unsaved changes" style={{ position: 'sticky', bottom: 16, marginTop: 18, padding: '10px 16px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: 'var(--shadow)', zIndex: 10 }}>
      <Icon n="info" s={16} />
      <span class="muted">{p.note || 'You have unsaved changes'}</span>
      <span class="grow" />
      <Btn kind="ghost" onClick={p.onReset}>Discard</Btn>
      <Btn kind="primary" icon="check" onClick={p.onSave}>Save changes</Btn>
    </div>
  );
}
