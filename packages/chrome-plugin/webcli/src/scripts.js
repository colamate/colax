/**
 * 注入到页面上下文执行的小脚本集合。
 * 所有脚本都是自包含 IIFE：每次 evaluate 时注入轻量 LIB（不依赖页面加载其他脚本）。
 * 元素引用约定：snapshot/find/forms 会为可见交互元素打上 data-wpro-ref="N" 属性，
 * 后续 click/fill/select 等可直接用引用编号（1 / [1] / @1）定位。
 */

export const LIB_JS = `
function __wproLib() {
  const norm = (s) => String(s == null ? '' : s).replace(/\\s+/g, ' ').trim();
  const isVisible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    let st;
    try { st = getComputedStyle(el); } catch (e) { return true; }
    if (!st) return true;
    if (st.display === 'none' || st.visibility === 'hidden' || st.visibility === 'collapse') return false;
    if (Number(st.opacity) === 0) return false;
    return true;
  };
  const textOf = (el) => norm(el.innerText || el.value || el.textContent || '');
  const labelText = (el) => {
    const parts = [];
    const attr = (n) => (el.getAttribute ? el.getAttribute(n) : '') || '';
    if (attr('aria-label')) parts.push(attr('aria-label'));
    if (el.id) {
      try {
        const l = document.querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(el.id) : el.id).replace(/"/g, '\\\\"') + '"]');
        if (l) parts.push(l.innerText || l.textContent || '');
      } catch (e) {}
    }
    try {
      const p = el.closest && el.closest('label');
      if (p) parts.push(p.innerText || p.textContent || '');
    } catch (e) {}
    if (attr('placeholder')) parts.push(attr('placeholder'));
    if (attr('title')) parts.push(attr('title'));
    return norm(parts.join(' '));
  };
  const describe = (el) => {
    const r = el.getBoundingClientRect();
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    const type = (el.getAttribute && el.getAttribute('type')) || '';
    let value = '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      value = type === 'password' ? (el.value ? '***' : '') : String(el.value == null ? '' : el.value);
    }
    let text = textOf(el);
    if (!text && (tag === 'input' || tag === 'textarea' || tag === 'select')) text = labelText(el);
    const out = {
      ref: (el.getAttribute && el.getAttribute('data-wpro-ref')) || undefined,
      tag,
      role: (el.getAttribute && el.getAttribute('role')) || undefined,
      type: type || undefined,
      text: text.slice(0, 160),
      name: (el.getAttribute && el.getAttribute('name')) || undefined,
      id: el.id || undefined,
      placeholder: (el.getAttribute && el.getAttribute('placeholder')) || undefined,
      ariaLabel: (el.getAttribute && el.getAttribute('aria-label')) || undefined,
      href: tag === 'a' && el.href ? String(el.href).slice(0, 300) : undefined,
      value: value ? value.slice(0, 160) : undefined,
      checked: tag === 'input' && (type === 'checkbox' || type === 'radio') ? !!el.checked : (el.getAttribute && el.getAttribute('aria-checked') === 'true' ? true : undefined),
      disabled: !!(el.disabled || (el.getAttribute && el.getAttribute('aria-disabled') === 'true')) || undefined,
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    };
    return out;
  };
  const INTERACTIVE_SEL =
    'a[href],button,input,select,textarea,[contenteditable="true"],[role="button"],[role="link"],[role="menuitem"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],[role="option"],[role="combobox"],[role="textbox"],[role="searchbox"],[role="listbox"],[role="slider"],[role="spinbutton"],[role="treeitem"],[onclick]';
  const cleanText = (el) => {
    const base = el.innerText || el.textContent || el.value || '';
    const extra = labelText(el);
    const t = norm(base + ' ' + extra).toLowerCase();
    return t;
  };
  const matchElements = (target, exact) => {
    const q = String(target == null ? '' : target).trim();
    if (!q) return [];
    const out = [];
    const seen = new Set();
    const push = (el) => {
      if (el && el.nodeType === 1 && isVisible(el) && !seen.has(el)) {
        seen.add(el);
        out.push(el);
      }
    };
    // 引用编号：1 / [1] / @1
    const m = q.match(/^@?\\[?(\\d+)\\]?$/);
    if (m) {
      const el = document.querySelector('[data-wpro-ref="' + m[1] + '"]');
      if (el) push(el);
      return out;
    }
    if (q.startsWith('css=')) {
      try { document.querySelectorAll(q.slice(4)).forEach(push); } catch (e) {}
      return out;
    }
    if (q.startsWith('xpath=')) {
      try {
        const r = document.evaluate(q.slice(6), document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        for (let i = 0; i < r.snapshotLength; i++) push(r.snapshotItem(i));
      } catch (e) {}
      return out;
    }
    if (q.startsWith('text=')) {
      const t = norm(q.slice(5)).toLowerCase();
      const all = Array.from(document.querySelectorAll('body *')).filter(isVisible).filter((el) => cleanText(el).includes(t));
      const score = (el) => {
        const interactive = el.matches(INTERACTIVE_SEL) ? 0 : 1;
        return interactive * 100000 + cleanText(el).length;
      };
      all.sort((a, b) => score(a) - score(b));
      const picked = [];
      for (const el of all) {
        if (picked.some((p) => p.contains(el))) continue;
        picked.push(el);
        if (picked.length >= 30) break;
      }
      picked.forEach(push);
      return out;
    }
    if (/^(label|placeholder|name|aria)=/.test(q)) {
      const idx = q.indexOf('=');
      const kind = q.slice(0, idx);
      const val = norm(q.slice(idx + 1)).toLowerCase();
      const controls = Array.from(document.querySelectorAll('input,textarea,select,button,[contenteditable="true"],[role="button"],[role="checkbox"]')).filter(isVisible);
      for (const el of controls) {
        let hay = '';
        const attr = (n) => (el.getAttribute ? el.getAttribute(n) : '') || '';
        if (kind === 'label') hay = labelText(el);
        else if (kind === 'placeholder') hay = attr('placeholder');
        else if (kind === 'name') hay = attr('name') || el.id || '';
        else hay = attr('aria-label');
        hay = norm(hay).toLowerCase();
        if (exact ? hay === val : hay.includes(val)) push(el);
      }
      return out;
    }
    // 先尝试 CSS 选择器
    try {
      const list = Array.from(document.querySelectorAll(q)).filter(isVisible);
      if (list.length) {
        list.forEach(push);
        return out;
      }
    } catch (e) {}
    const needle = norm(q).toLowerCase();
    // 再尝试语义：可交互元素文本匹配
    const clicks = Array.from(document.querySelectorAll(INTERACTIVE_SEL)).filter(isVisible);
    for (const el of clicks) {
      const t = cleanText(el);
      if (exact ? t === needle : t.includes(needle)) push(el);
    }
    if (out.length) {
      out.sort((a, b) => cleanText(a).length - cleanText(b).length);
      return out.slice(0, 30);
    }
    // 最后：任意包含文本的可见元素，优先最深/最小
    const all = Array.from(document.querySelectorAll('body *')).filter(isVisible).filter((el) => cleanText(el).includes(needle));
    all.sort((a, b) => cleanText(a).length - cleanText(b).length);
    all.slice(0, 10).forEach(push);
    return out;
  };
  const resolveOne = (target, exact) => {
    if (target === null || target === undefined || target === '') {
      const ae = document.activeElement;
      if (ae && ae !== document.body) return { ok: true, el: ae, matches_n: 1 };
      return { ok: false, error: 'No focused element; provide a target' };
    }
    const els = matchElements(target, exact);
    if (!els.length) return { ok: false, error: 'Target not found: ' + target };
    return { ok: true, el: els[0], matches_n: els.length };
  };
  const clickEl = (el) => {
    try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
    try { el.click(); return true; } catch (e) {}
    try {
      const r = el.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      el.dispatchEvent(new MouseEvent('mousedown', opts));
      el.dispatchEvent(new MouseEvent('mouseup', opts));
      el.dispatchEvent(new MouseEvent('click', opts));
      return true;
    } catch (e) { return false; }
  };
  const setNativeValue = (el, value) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea') {
      const proto = tag === 'input' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      let desc = null;
      try { desc = Object.getOwnPropertyDescriptor(proto, 'value'); } catch (e) {}
      try { el.focus(); } catch (e) {}
      try {
        if (desc && desc.set) desc.set.call(el, value);
        else el.value = value;
      } catch (e) { el.value = value; }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if (el.isContentEditable) {
      try { el.focus(); } catch (e) {}
      el.textContent = value;
      try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value })); }
      catch (e) { el.dispatchEvent(new Event('input', { bubbles: true })); }
      return true;
    }
    return false;
  };
  const assignRefs = (els, start) => {
    let n = start == null ? 1 : start;
    const out = [];
    for (const el of els) {
      try { el.setAttribute('data-wpro-ref', String(n)); } catch (e) {}
      out.push(el);
      n++;
    }
    return out;
  };
  const clearRefs = () => {
    try { document.querySelectorAll('[data-wpro-ref]').forEach((el) => el.removeAttribute('data-wpro-ref')); } catch (e) {}
  };
  return { norm, isVisible, textOf, labelText, describe, matchElements, resolveOne, clickEl, setNativeValue, assignRefs, clearRefs, INTERACTIVE_SEL, cleanText };
}
`;

const wrap = (body) => `(async () => {\nconst W = (${LIB_JS})();\n${body}\n})()`;

export function snapshotScript(max = 120) {
  return wrap(`
W.clearRefs();
const selector = W.INTERACTIVE_SEL;
const seen = new Set();
const list = [];
for (const el of document.querySelectorAll(selector)) {
  if (!W.isVisible(el)) continue;
  if (seen.has(el)) continue;
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (tag === 'input' && type === 'hidden') continue;
  seen.add(el);
  list.push(el);
}
const limited = list.slice(0, ${JSON.stringify(max)});
W.assignRefs(limited, 1);
const elements = limited.map((el) => W.describe(el));
return {
  url: location.href,
  title: document.title,
  readyState: document.readyState,
  viewport: { width: innerWidth, height: innerHeight },
  scrollY: Math.round(scrollY),
  scrollHeight: document.documentElement.scrollHeight,
  total_matched: list.length,
  count: elements.length,
  elements,
};
`);
}

export function findScript(query, opts = {}) {
  return wrap(`
W.clearRefs();
const exact = ${JSON.stringify(!!opts.exact)};
const max = ${JSON.stringify(opts.limit ?? 20)};
const els = W.matchElements(${JSON.stringify(query)}, exact).slice(0, max);
W.assignRefs(els, 1);
return {
  query: ${JSON.stringify(query)},
  matches_n: els.length,
  entries: els.map((el, i) => Object.assign({ ref: i + 1 }, W.describe(el))),
};
`);
}

/** 定位并滚动到元素，返回其视口中心坐标（供原生 CDP 鼠标事件使用） */
export function locateScript(target, opts = {}) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, ${JSON.stringify(!!opts.exact)});
if (!r.ok) return r;
const el = r.el;
if (el.disabled || (el.getAttribute && el.getAttribute('aria-disabled') === 'true')) {
  return { ok: false, error: 'Element is disabled', target: W.describe(el) };
}
try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
const rect = el.getBoundingClientRect();
return {
  ok: true,
  matches_n: r.matches_n,
  target: W.describe(el),
  center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
  rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
};
`);
}

export function jsClickScript(target, opts = {}) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, ${JSON.stringify(!!opts.exact)});
if (!r.ok) return r;
const el = r.el;
if (el.disabled || (el.getAttribute && el.getAttribute('aria-disabled') === 'true')) {
  return { ok: false, error: 'Element is disabled', target: W.describe(el) };
}
const desc = W.describe(el);
const ok = W.clickEl(el);
return { ok, matches_n: r.matches_n, target: desc };
`);
}

export function fillScript(target, value, opts = {}) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, ${JSON.stringify(!!opts.exact)});
if (!r.ok) return r;
const el = r.el;
const tag = el.tagName.toLowerCase();
const type = (el.getAttribute('type') || '').toLowerCase();
if (tag === 'select') return { ok: false, error: 'Element is a <select>; use the "select" command instead', target: W.describe(el) };
if (type === 'checkbox' || type === 'radio' || el.getAttribute('role') === 'checkbox' || el.getAttribute('role') === 'switch') {
  const want = ${JSON.stringify(value)} === true || ['true', '1', 'yes', 'on', 'checked'].indexOf(String(${JSON.stringify(value)}).toLowerCase()) >= 0;
  const cur = type === 'radio' ? !!el.checked : (el.type === 'checkbox' ? !!el.checked : el.getAttribute('aria-checked') === 'true');
  let changed = false;
  if (cur !== want) { W.clickEl(el); changed = true; }
  const after = type === 'radio' || el.type === 'checkbox' ? !!el.checked : el.getAttribute('aria-checked') === 'true';
  return { ok: true, filled: true, verified: after === want, changed, target: W.describe(el), actual: after };
}
if (tag !== 'input' && tag !== 'textarea' && !el.isContentEditable) {
  return { ok: false, error: 'Target is not fillable: <' + tag + '>', target: W.describe(el) };
}
const val = ${JSON.stringify(value)};
W.setNativeValue(el, val);
let actual = tag === 'input' || tag === 'textarea' ? el.value : (el.innerText || el.textContent || '');
const normCompare = ${JSON.stringify(!!opts.looseCompare)};
const verified = normCompare ? (W.norm(actual) === W.norm(val)) : (String(actual) === String(val));
if (${JSON.stringify(!!opts.blur)}) { try { el.blur(); } catch (e) {} }
return { ok: true, filled: true, verified, target: W.describe(el), actual: String(actual).slice(0, 300), matches_n: r.matches_n };
`);
}

export function clearAndFocusScript(target, opts = {}) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, ${JSON.stringify(!!opts.exact)});
if (!r.ok) return r;
const el = r.el;
const tag = el.tagName.toLowerCase();
if (tag !== 'input' && tag !== 'textarea' && !el.isContentEditable) {
  return { ok: false, error: 'Target is not typable: <' + tag + '>', target: W.describe(el) };
}
try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
try { el.focus(); } catch (e) {}
if (${JSON.stringify(!!opts.clear)}) {
  if (tag === 'input' || tag === 'textarea') {
    try { el.select(); } catch (e) {}
    W.setNativeValue(el, '');
  } else {
    el.textContent = '';
    try { el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })); } catch (e) {}
  }
}
return { ok: true, target: W.describe(el), focused: document.activeElement === el || el.contains(document.activeElement) };
`);
}

export function readValueScript(target) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, false);
if (!r.ok) return r;
const el = r.el;
const tag = el.tagName.toLowerCase();
let actual = '';
if (tag === 'input' || tag === 'textarea' || tag === 'select') actual = String(el.value == null ? '' : el.value);
else actual = String(el.innerText || el.textContent || '');
return { ok: true, actual, target: W.describe(el) };
`);
}

export function selectScript(target, option) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, false);
if (!r.ok) return r;
let el = r.el;
if (el.tagName.toLowerCase() !== 'select') {
  const s = el.closest && el.closest('select');
  if (!s) return { ok: false, error: 'Target is not a <select>', target: W.describe(el) };
  el = s;
}
const want = String(${JSON.stringify(option)});
const opts = Array.from(el.options || []);
const norm = W.norm;
let picked = opts.find((o) => o.value === want);
if (!picked) picked = opts.find((o) => norm(o.textContent) === norm(want));
if (!picked) picked = opts.find((o) => norm(o.textContent).toLowerCase().includes(norm(want).toLowerCase()) || String(o.value).toLowerCase().includes(want.toLowerCase()));
if (!picked) return { ok: false, error: 'Option not found: ' + want, options: opts.slice(0, 40).map((o) => ({ value: o.value, text: norm(o.textContent), selected: o.selected })) };
el.value = picked.value;
el.dispatchEvent(new Event('input', { bubbles: true }));
el.dispatchEvent(new Event('change', { bubbles: true }));
return { ok: true, selected: true, value: el.value, text: norm(picked.textContent), target: W.describe(el) };
`);
}

export function checkScript(target, want) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, false);
if (!r.ok) return r;
const el = r.el;
const tag = el.tagName.toLowerCase();
const type = (el.getAttribute('type') || '').toLowerCase();
const isNative = tag === 'input' && (type === 'checkbox' || type === 'radio');
const getState = () => isNative ? !!el.checked : (el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true');
const before = getState();
let changed = false;
if (before !== ${JSON.stringify(!!want)}) {
  W.clickEl(el);
  changed = true;
}
const after = getState();
return { ok: true, checked: after, changed, verified: after === ${JSON.stringify(!!want)}, target: W.describe(el) };
`);
}

export function hoverScript(target) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, false);
if (!r.ok) return r;
const el = r.el;
try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
const rect = el.getBoundingClientRect();
const opts = { bubbles: true, cancelable: true, view: window, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
try { el.dispatchEvent(new MouseEvent('mouseover', opts)); el.dispatchEvent(new MouseEvent('mouseenter', opts)); el.dispatchEvent(new MouseEvent('mousemove', opts)); } catch (e) {}
return { ok: true, matches_n: r.matches_n, target: W.describe(el), center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } };
`);
}

export function focusElementScript(target) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, false);
if (!r.ok) return r;
const el = r.el;
try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
try { el.focus(); } catch (e) {}
return { ok: true, focused: document.activeElement === el, target: W.describe(el) };
`);
}

export function submitScript(target) {
  return wrap(`
let el = null;
let scope = null;
const target = ${JSON.stringify(target ?? null)};
if (target !== null && target !== undefined && target !== '') {
  const r = W.resolveOne(target, false);
  if (!r.ok) return r;
  el = r.el;
} else {
  const forms = Array.from(document.querySelectorAll('form')).filter(W.isVisible);
  const submitBtn = Array.from(document.querySelectorAll('button[type="submit"], input[type="submit"], button:not([type])')).filter(W.isVisible);
  if (forms.length) { scope = forms[0]; el = forms[0]; }
  else if (submitBtn.length) { el = submitBtn[0]; }
  else {
    const btns = Array.from(document.querySelectorAll('button,[role="button"]')).filter(W.isVisible);
    const hit = btns.find((b) => /提交|保存|确定|确认|搜索|查询|登录|注册|send|submit|save|search/i.test(W.norm(b.innerText)));
    if (hit) el = hit;
  }
  if (!el) return { ok: false, error: 'No form or submit button found' };
}
const tag = el.tagName.toLowerCase();
const type = (el.getAttribute('type') || '').toLowerCase();
let method = '';
let desc = W.describe(el);
if (tag === 'form') {
  try {
    if (typeof el.requestSubmit === 'function') el.requestSubmit();
    else el.submit();
    method = 'requestSubmit';
  } catch (e) {
    try { el.submit(); method = 'submit'; } catch (e2) { return { ok: false, error: String(e2 && e2.message || e2) }; }
  }
} else if (tag === 'button' && (!type || type === 'submit') && el.form) {
  W.clickEl(el);
  method = 'click-submit-button';
} else {
  W.clickEl(el);
  method = 'click';
}
return { ok: true, submitted: true, method, target: desc };
`);
}

export function formsScript(index = null) {
  return wrap(`
W.clearRefs();
const onlyIndex = ${index === null || index === undefined ? 'null' : JSON.stringify(Number(index))};
let refSeq = 1;
const fieldInfo = (el) => {
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute('type') || '').toLowerCase();
  try { el.setAttribute('data-wpro-ref', String(refSeq)); } catch (e) {}
  refSeq++;
  const desc = W.describe(el);
  const isCheckable = tag === 'input' && (type === 'checkbox' || type === 'radio');
  const info = {
    ref: el.getAttribute('data-wpro-ref'),
    tag,
    type: type || undefined,
    name: desc.name,
    id: desc.id,
    label: W.labelText(el) || desc.ariaLabel || (tag === 'button' ? desc.text : undefined) || undefined,
    placeholder: desc.placeholder,
    value: isCheckable ? undefined : desc.value,
    checked: desc.checked,
    disabled: desc.disabled,
    required: !!(el.required || (el.getAttribute('aria-required') === 'true')) || undefined,
  };
  if (tag === 'select') {
    info.options = Array.from(el.options || []).map((o) => ({ value: o.value, text: W.norm(o.textContent), selected: o.selected }));
  }
  return info;
};
const forms = Array.from(document.querySelectorAll('form')).filter((f) => W.isVisible(f) || (W.norm(f.innerText).length > 0));
const seen = new Set();
const out = [];
forms.forEach((f, idx) => {
  if (onlyIndex !== null && idx + 1 !== onlyIndex) {
    f.querySelectorAll('input,select,textarea,button,[contenteditable="true"]').forEach((el) => seen.add(el));
    return;
  }
  const fields = Array.from(f.querySelectorAll('input,select,textarea,button,[contenteditable="true"],[role="checkbox"],[role="switch"]'))
    .filter((el) => {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (type === 'hidden') return false;
      if (seen.has(el)) return false;
      return W.isVisible(el);
    });
  fields.forEach((el) => seen.add(el));
  out.push({
    index: idx + 1,
    id: f.id || undefined,
    name: f.getAttribute('name') || undefined,
    action: f.getAttribute('action') || undefined,
    method: f.getAttribute('method') || undefined,
    fields: fields.map(fieldInfo),
  });
});
const loose = Array.from(document.querySelectorAll('input,select,textarea,[contenteditable="true"],[role="checkbox"],[role="switch"]'))
  .filter((el) => {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'hidden' || seen.has(el)) return false;
    if (el.closest('form')) return false;
    return W.isVisible(el);
  })
  .slice(0, 100);
return {
  url: location.href,
  title: document.title,
  form_count: out.length,
  forms: out,
  loose_fields: onlyIndex === null ? loose.map(fieldInfo) : [],
};
`);
}

/** 通用表单批量填充：按 name / id / label / placeholder / aria-label 或 CSS 选择器匹配字段 */
export function fillFormScript(data, opts = {}) {
  return wrap(`
const data = ${JSON.stringify(data)};
const opts = ${JSON.stringify(opts)};
const formIndex = opts.formIndex ? Number(opts.formIndex) : null;
let scope = document;
if (formIndex) {
  const forms = Array.from(document.querySelectorAll('form')).filter((f) => W.isVisible(f) || W.norm(f.innerText).length > 0);
  scope = forms[formIndex - 1];
  if (!scope) return { ok: false, error: 'Form index ' + formIndex + ' not found (form_count=' + forms.length + ')' };
}
const fields = Array.from(scope.querySelectorAll('input,select,textarea,[contenteditable="true"],[role="checkbox"],[role="switch"]'))
  .filter((el) => {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'hidden') return false;
    return W.isVisible(el);
  });
const norm = W.norm;
const results = [];
const keys = Object.keys(data);
for (const key of keys) {
  const wanted = data[key];
  let el = null;
  // 1) 直接 CSS 选择器 key
  try {
    if (key.startsWith('css=')) el = scope.querySelector(key.slice(4));
    else if (/^[#.\\[]/.test(key) || key.includes('>')) el = scope.querySelector(key);
  } catch (e) {}
  if (el && !W.isVisible(el)) el = null;
  // 2) name / id / label / placeholder / aria-label 精确或包含匹配
  if (!el) {
    const k = norm(key).toLowerCase();
    const cands = fields.map((f) => {
      const attr = (n) => (f.getAttribute ? f.getAttribute(n) : '') || '';
      const bag = [attr('name'), f.id, W.labelText(f), attr('placeholder'), attr('aria-label')]
        .map((v) => norm(v).toLowerCase())
        .filter(Boolean);
      return { el: f, bag };
    });
    const exact = cands.find((c) => c.bag.some((v) => v === k));
    const incl = cands.find((c) => c.bag.some((v) => v.includes(k) || k.includes(v) && v.length > 1));
    el = (exact || incl)?.el || null;
  }
  if (!el) {
    results.push({ key, ok: false, error: 'field not found' });
    continue;
  }
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (tag === 'select') {
    const want = String(wanted);
    const options = Array.from(el.options || []);
    let picked = options.find((o) => o.value === want) || options.find((o) => norm(o.textContent) === norm(want)) || options.find((o) => norm(o.textContent).toLowerCase().includes(want.toLowerCase()));
    if (!picked) {
      results.push({ key, ok: false, error: 'option not found: ' + want, options: options.slice(0, 30).map((o) => ({ value: o.value, text: norm(o.textContent) })) });
      continue;
    }
    el.value = picked.value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    results.push({ key, ok: true, ref: W.describe(el).ref, field: W.describe(el), value: el.value });
    continue;
  }
  const isCheckable = type === 'checkbox' || type === 'radio' || el.getAttribute('role') === 'checkbox' || el.getAttribute('role') === 'switch';
  if (isCheckable) {
    const want = typeof wanted === 'boolean' ? wanted : ['true', '1', 'yes', 'on', 'checked'].includes(String(wanted).toLowerCase());
    const cur = type === 'radio' || type === 'checkbox' ? !!el.checked : el.getAttribute('aria-checked') === 'true';
    if (cur !== want) W.clickEl(el);
    results.push({ key, ok: true, ref: W.describe(el).ref, field: W.describe(el), value: want });
    continue;
  }
  if (tag !== 'input' && tag !== 'textarea' && !el.isContentEditable) {
    results.push({ key, ok: false, error: 'field is not fillable: <' + tag + '>' });
    continue;
  }
  const val = typeof wanted === 'object' && wanted !== null ? JSON.stringify(wanted) : String(wanted);
  W.setNativeValue(el, val);
  const actual = tag === 'input' || tag === 'textarea' ? el.value : (el.innerText || el.textContent || '');
  const verified = tag === 'input' || tag === 'textarea' ? String(actual) === val : norm(actual) === norm(val);
  results.push({ key, ok: true, verified, ref: W.describe(el).ref, field: W.describe(el), value: String(actual).slice(0, 200) });
}
return {
  ok: true,
  filled_count: results.filter((r) => r.ok).length,
  not_found: results.filter((r) => !r.ok).map((r) => r.key),
  results,
  url: location.href,
};
`);
}

/** 清空表单字段（clear-form）：把文本类字段置空、复选/单选框取消勾选、下拉框恢复默认项 */
export function clearFormScript(opts = {}) {
  return wrap(`
const opts = ${JSON.stringify(opts)};
const formIndex = opts.formIndex ? Number(opts.formIndex) : null;
let scope = document;
let scopeLabel = 'document';
if (formIndex) {
  const forms = Array.from(document.querySelectorAll('form')).filter((f) => W.isVisible(f) || W.norm(f.innerText).length > 0);
  scope = forms[formIndex - 1];
  if (!scope) return { ok: false, error: 'Form index ' + formIndex + ' not found (form_count=' + forms.length + ')' };
  scopeLabel = 'form #' + formIndex;
} else if (!opts.all) {
  const forms = Array.from(document.querySelectorAll('form')).filter((f) => W.isVisible(f) || W.norm(f.innerText).length > 0);
  if (forms.length) { scope = forms[0]; scopeLabel = 'form #1'; }
}
const skipTypes = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'file']);
const els = Array.from(scope.querySelectorAll('input,select,textarea,[contenteditable="true"],[role="checkbox"],[role="switch"]'))
  .filter((el) => {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (skipTypes.has(type)) return false;
    return W.isVisible(el) && !el.disabled && !el.readOnly;
  });
const results = [];
for (const el of els) {
  const tag = el.tagName.toLowerCase();
  const type = (el.getAttribute('type') || '').toLowerCase();
  if (tag === 'select') {
    const optsList = Array.from(el.options || []);
    const def = optsList.find((o) => o.defaultSelected) || optsList[0];
    const val = def ? def.value : '';
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    results.push({ tag, name: W.describe(el).name || '', ref: W.describe(el).ref, cleared: true, value: el.value });
    continue;
  }
  if (tag === 'input' && (type === 'checkbox' || type === 'radio') || el.getAttribute('role') === 'checkbox' || el.getAttribute('role') === 'switch') {
    if (el.checked) { el.checked = false; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    results.push({ tag, name: W.describe(el).name || '', ref: W.describe(el).ref, cleared: !el.checked, value: false });
    continue;
  }
  const before = tag === 'input' || tag === 'textarea' ? el.value : (el.innerText || el.textContent || '');
  const ok = W.setNativeValue(el, '');
  const after = tag === 'input' || tag === 'textarea' ? el.value : (el.innerText || el.textContent || '');
  results.push({ tag, name: W.describe(el).name || '', ref: W.describe(el).ref, cleared: ok && after === '', had_value: String(before).length > 0 });
}
return { ok: true, scope: scopeLabel, cleared_count: results.filter((r) => r.cleared).length, fields: results };
`);
}

export function tablesScript(selector = null, index = null) {
  return wrap(`
const sel = ${JSON.stringify(selector)};
let roots = [];
if (sel) {
  try { roots = Array.from(document.querySelectorAll(sel)); } catch (e) { return { error: 'Invalid selector: ' + sel }; }
} else {
  roots = Array.from(document.querySelectorAll('table'));
}
if (!roots.length) return { tables: [], count: 0 };
const out = [];
const seenTables = new Set();
const processTable = (t, idx) => {
  if (seenTables.has(t)) return;
  seenTables.add(t);
  const rowEls = Array.from(t.querySelectorAll('tr')).filter((r) => W.isVisible(r));
  const grid = rowEls.map((r) => Array.from(r.querySelectorAll('th,td')).map((c) => W.norm(c.innerText || c.textContent)));
  const nonEmpty = grid.filter((r) => r.some((c) => c !== ''));
  if (!nonEmpty.length) return;
  const firstRow = rowEls[0];
  const hasTh = firstRow && Array.from(firstRow.querySelectorAll('th')).length > 0;
  let headers;
  let rows;
  if (hasTh) {
    headers = grid[0].map((h, i) => h || 'col' + (i + 1));
    rows = nonEmpty.slice(1);
  } else {
    const width = Math.max(...nonEmpty.map((r) => r.length));
    headers = Array.from({ length: width }, (_, i) => 'col' + (i + 1));
    rows = nonEmpty;
  }
  out.push({ index: idx + 1, headers, rows, row_count: rows.length, visible: W.isVisible(t) });
};
if (sel) roots.forEach((el, i) => {
  const tag = el.tagName.toLowerCase();
  if (tag === 'table') processTable(el, i);
  else {
    const nested = Array.from(el.querySelectorAll('table'));
    if (nested.length) nested.forEach((t, j) => processTable(t, i + j));
  }
});
else roots.forEach((t, i) => processTable(t, i));
if (${index === null || index === undefined ? 'false' : 'true'}) {
  const hit = out.find((t) => t.index === ${index === null || index === undefined ? 'null' : JSON.stringify(Number(index))});
  return { tables: hit ? [hit] : [], count: hit ? 1 : 0 };
}
return { tables: out, count: out.length };
`);
}

export function linksScript(selector = null, limit = 100) {
  return wrap(`
const sel = ${JSON.stringify(selector)};
let root = document;
if (sel) {
  try { root = document.querySelector(sel); } catch (e) { return { error: 'Invalid selector: ' + sel }; }
  if (!root) return { error: 'Selector not found: ' + sel };
}
const max = ${JSON.stringify(limit)};
const seen = new Set();
const out = [];
for (const a of root.querySelectorAll('a[href]')) {
  if (!W.isVisible(a)) continue;
  const href = a.href;
  if (!href || !/^https?:/i.test(href)) continue;
  if (seen.has(href)) continue;
  const text = W.norm(a.innerText || a.getAttribute('aria-label') || a.getAttribute('title') || '');
  if (!text) continue;
  seen.add(href);
  out.push({ text: text.slice(0, 200), url: href });
  if (out.length >= max) break;
}
return out;
`);
}

export function extractScript(selector = null) {
  return wrap(`
const sel = ${JSON.stringify(selector)};
let root = null;
if (sel) {
  try { root = document.querySelector(sel); } catch (e) { return { notFound: false, error: 'Invalid selector: ' + sel }; }
  if (!root) return { notFound: true, error: 'Selector not found: ' + sel };
} else {
  root = document.querySelector('main') || document.querySelector('article') || document.querySelector('[role="main"]') || document.body || document.documentElement;
}
if (!root) return { notFound: true, error: 'No content root' };
const meta = {
  url: location.href,
  title: document.title || '',
  description: (document.querySelector('meta[name="description"]') || {}).content || '',
  h1: W.norm((document.querySelector('h1') || {}).innerText || ''),
};
const clone = root.cloneNode(true);
const dropSel = 'script,style,noscript,template,svg,canvas,iframe,nav,header,footer,aside,[role="navigation"],[role="banner"],[role="contentinfo"],[role="complementary"],[aria-hidden="true"],[hidden]';
try { clone.querySelectorAll(dropSel).forEach((n) => n.remove()); } catch (e) {}
try {
  clone.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes || [])) {
      if (a.name.startsWith('on') || a.name === 'style' || a.name.startsWith('data-') || a.name === 'aria-hidden') el.removeAttribute(a.name);
    }
    if (el.tagName && el.tagName.toLowerCase() === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'hidden') el.remove();
  });
} catch (e) {}
const abs = (u) => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
function children(n) {
  let s = '';
  for (const c of Array.from(n.childNodes || [])) s += md(c);
  return s;
}
function md(node) {
  if (node.nodeType === 3) return String(node.nodeValue || '').replace(/[\\t\\r\\n ]+/g, ' ');
  if (node.nodeType !== 1) return '';
  const tag = node.tagName.toLowerCase();
  if (tag === 'br') return '\\n';
  if (tag === 'hr') return '\\n\\n---\\n\\n';
  if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg' || tag === 'iframe' || tag === 'canvas') return '';
  if (/^h[1-6]$/.test(tag)) {
    const lvl = Number(tag[1]);
    const t = W.norm(children(node));
    return t ? '\\n\\n' + '#'.repeat(lvl) + ' ' + t + '\\n\\n' : '';
  }
  if (tag === 'p') { const t = children(node).trim(); return t ? '\\n\\n' + t + '\\n\\n' : ''; }
  if (tag === 'a') {
    const href = node.getAttribute('href');
    const t = W.norm(children(node));
    if (!href || /^(javascript|#)/i.test(href)) return t;
    if (!t) return '';
    return '[' + t + '](' + abs(href) + ')';
  }
  if (tag === 'img') {
    const alt = node.getAttribute('alt') || '';
    const src = node.getAttribute('src') || node.getAttribute('data-src') || '';
    return src && !src.startsWith('data:') ? '![' + alt + '](' + abs(src) + ')' : '';
  }
  if (tag === 'strong' || tag === 'b') { const t = children(node).trim(); return t ? '**' + t + '**' : ''; }
  if (tag === 'em' || tag === 'i') { const t = children(node).trim(); return t ? '*' + t + '*' : ''; }
  if (tag === 'code') { const t = W.norm(children(node)); return t ? '\\x60' + t + '\\x60' : ''; }
  if (tag === 'pre') { const raw = String(node.textContent || '').replace(/\\n+$/, ''); return '\\n\\n\\x60\\x60\\x60\\n' + raw + '\\n\\x60\\x60\\x60\\n\\n'; }
  if (tag === 'blockquote') {
    const t = children(node).trim();
    return t ? '\\n\\n' + t.split('\\n').filter(Boolean).map((l) => '> ' + l.trim()).join('\\n') + '\\n\\n' : '';
  }
  if (tag === 'ul' || tag === 'ol') {
    const items = [];
    let i = 0;
    for (const li of Array.from(node.children || [])) {
      if (li.tagName.toLowerCase() !== 'li') continue;
      i++;
      const body = children(li).trim().replace(/\\n{2,}/g, '\\n').split('\\n').map((l) => l.trim()).filter(Boolean).join('\\n  ');
      if (body) items.push((tag === 'ol' ? i + '. ' : '- ') + body);
    }
    return items.length ? '\\n\\n' + items.join('\\n') + '\\n\\n' : '';
  }
  if (tag === 'table') {
    const rows = Array.from(node.querySelectorAll('tr')).map((tr) => Array.from(tr.querySelectorAll('th,td')).map((c) => W.norm(children(c)).replace(/\\|/g, '\\\\|')));
    const nonEmpty = rows.filter((r) => r.some((c) => c));
    if (!nonEmpty.length) return '';
    const width = Math.max(...nonEmpty.map((r) => r.length));
    const pad = (r) => { const c = r.slice(); while (c.length < width) c.push(''); return c; };
    const first = node.querySelector('tr');
    const hasTh = first && first.querySelectorAll('th').length > 0;
    let header = hasTh ? pad(nonEmpty[0]) : Array.from({ length: width }, (_, i) => 'col' + (i + 1));
    let body = hasTh ? nonEmpty.slice(1) : nonEmpty;
    const lines = ['| ' + header.join(' | ') + ' |', '| ' + header.map(() => '---').join(' | ') + ' |'];
    for (const r of body) lines.push('| ' + pad(r).join(' | ') + ' |');
    return '\\n\\n' + lines.join('\\n') + '\\n\\n';
  }
  if (tag === 'li') return children(node);
  if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'main' || tag === 'header' || tag === 'footer' || tag === 'figure' || tag === 'figcaption' || tag === 'details' || tag === 'summary' || tag === 'form' || tag === 'fieldset') {
    return '\\n' + children(node) + '\\n';
  }
  return children(node);
}
let markdown = '';
try { markdown = md(clone); } catch (e) { markdown = ''; }
markdown = markdown.replace(/[ \\t]+\\n/g, '\\n').replace(/\\n{3,}/g, '\\n\\n').trim();
let plain = '';
try { plain = String(clone.textContent || '').replace(/\\s+/g, ' ').trim(); } catch (e) {}
return {
  ok: true,
  url: meta.url,
  title: meta.title,
  description: meta.description,
  h1: meta.h1,
  markdown_length: markdown.length,
  text_length: plain.length,
  markdown,
  text: plain.length > 20000 ? plain.slice(0, 20000) : plain,
};
`);
}

export function htmlScript(selector = null, maxLen = 200000) {
  return wrap(`
const sel = ${JSON.stringify(selector)};
let el = document.documentElement;
if (sel) {
  try { el = document.querySelector(sel); } catch (e) { return { error: 'Invalid selector: ' + sel }; }
  if (!el) return { error: 'Selector not found: ' + sel };
}
let html = el.outerHTML || '';
const max = ${JSON.stringify(maxLen)};
const truncated = html.length > max;
if (truncated) html = html.slice(0, max);
return { url: location.href, title: document.title, length: html.length, truncated, html };
`);
}

export function textScript(selector = null, maxLen = 200000) {
  return wrap(`
const sel = ${JSON.stringify(selector)};
let el = document.body || document.documentElement;
if (sel) {
  try { el = document.querySelector(sel); } catch (e) { return { error: 'Invalid selector: ' + sel }; }
  if (!el) return { error: 'Selector not found: ' + sel };
}
let text = String(el.innerText || el.textContent || '');
const max = ${JSON.stringify(maxLen)};
const truncated = text.length > max;
if (truncated) text = text.slice(0, max);
return { url: location.href, title: document.title, length: text.length, truncated, text };
`);
}

export function scrollScript(direction = 'down', amount = 500) {
  return wrap(`
const dir = ${JSON.stringify(direction)};
const amt = Number(${JSON.stringify(amount)}) || 500;
if (dir === 'top') window.scrollTo(0, 0);
else if (dir === 'bottom') window.scrollTo(0, document.documentElement.scrollHeight);
else if (dir === 'up') window.scrollBy(0, -Math.abs(amt));
else if (dir === 'left') window.scrollBy(-Math.abs(amt), 0);
else if (dir === 'right') window.scrollBy(Math.abs(amt), 0);
else window.scrollBy(0, Math.abs(amt));
await new Promise((r) => setTimeout(r, 250));
return { ok: true, scrollY: Math.round(window.scrollY), scrollHeight: document.documentElement.scrollHeight, innerHeight: window.innerHeight };
`);
}

export function markUploadTargetScript(target, token) {
  return wrap(`
const r = W.resolveOne(${JSON.stringify(target)}, false);
if (!r.ok) return r;
const el = r.el;
try { el.setAttribute('data-wpro-upload', ${JSON.stringify(token)}); } catch (e) {}
return { ok: true, target: W.describe(el) };
`);
}

export function unmarkUploadTargetScript(token) {
  return wrap(`
try { document.querySelectorAll('[data-wpro-upload="' + ${JSON.stringify(token)} + '"]').forEach((el) => el.removeAttribute('data-wpro-upload')); } catch (e) {}
return true;
`);
}

export function waitForConditionScript(kind, value, timeoutMs) {
  const lit = JSON.stringify(value);
  const timeout = Number(timeoutMs) || 10000;
  return wrap(`
const kind = ${JSON.stringify(kind)};
const value = ${lit};
const timeout = ${timeout};
const deadline = Date.now() + timeout;
const check = () => {
  if (kind === 'selector') {
    try { const el = document.querySelector(value); return !!(el && W.isVisible(el)); } catch (e) { return false; }
  }
  if (kind === 'text') {
    const t = String(value || '').toLowerCase();
    return String(document.body ? document.body.innerText : '').toLowerCase().includes(t);
  }
  if (kind === 'fn') {
    try { return !!eval(String(value)); } catch (e) { return false; }
  }
  if (kind === 'url') {
    if (value instanceof Object) { return new RegExp(value.pattern, value.flags || '').test(location.href); }
    return location.href.includes(String(value));
  }
  return true;
};
while (Date.now() < deadline) {
  if (check()) return { ok: true, matched: true, url: location.href };
  await new Promise((r) => setTimeout(r, 200));
}
return { ok: false, matched: false, timeout: true, url: location.href };
`);
}

export function settleScript(maxMs = 1200, quietMs = 300) {
  return `
new Promise((resolve) => {
  const start = Date.now();
  const max = ${Number(maxMs) || 1200};
  const quiet = ${Number(quietMs) || 300};
  let last = Date.now();
  let mo = null;
  try {
    mo = new MutationObserver(() => { last = Date.now(); });
    mo.observe(document.documentElement || document, { childList: true, subtree: true });
  } catch (e) {}
  const timer = setInterval(() => {
    const now = Date.now();
    const loaded = document.readyState === 'complete';
    if (loaded && (now - last >= quiet || now - start >= max)) {
      clearInterval(timer);
      if (mo) { try { mo.disconnect(); } catch (e) {} }
      resolve(true);
    }
  }, 100);
  setTimeout(() => { clearInterval(timer); if (mo) { try { mo.disconnect(); } catch (e) {} } resolve(true); }, max + 3000);
})`;
}

export const STEALTH_JS = `(() => {
  try {
    if (!window.__wproStealth) {
      window.__wproStealth = true;
      try { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }); } catch (e) {}
    }
  } catch (e) {}
  return true;
})()`;
