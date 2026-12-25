// React's own JSX functions, with one step before them: in Gujarati, the texts inside an
// element and its spoken labels are translated. So pages keep plain English texts, and a
// name or a note is left alone by putting translate="no" on its element.
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime';
import type { ElementType, ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { t, useLang } from '.';

export { Fragment };
type Props = Record<string, unknown> & { children?: ReactNode };

// Links come from a package, so the elements inside them don't pass here
const OURS = new Set<unknown>([Fragment, Link, NavLink]);
const LABELS = ['aria-label', 'placeholder', 'title', 'alt', 'data-label'];
const isText = (x: unknown): x is string | number => typeof x === 'string' || typeof x === 'number';
const nothing = (x: unknown) => x === null || x === undefined || typeof x === 'boolean';

/** "3", " of ", "20" is one sentence, so it is translated as one. The other places stay, empty, as React counts them. */
function texts(children: unknown[]): unknown[] {
  const out = [...children];
  for (let i = 0; i < out.length; i++) {
    if (Array.isArray(out[i])) { out[i] = texts(out[i] as unknown[]); continue; }
    if (!isText(out[i])) continue;
    let end = i;
    let all = '';
    for (let j = i; j < out.length && (isText(out[j]) || nothing(out[j])); j++) if (isText(out[j])) { all += String(out[j]); end = j; }
    out[i] = t(all);
    for (let j = i + 1; j <= end; j++) out[j] = null;
    i = end;
  }
  return out;
}

function translated(type: ElementType, props: Props): Props {
  if ((typeof type !== 'string' && !OURS.has(type)) || props.translate === 'no') return props;
  let next = props;
  for (const key of LABELS) {
    const value = props[key];
    if (typeof value === 'string') next = { ...next, [key]: t(value) };
  }
  const { children } = props;
  if (isText(children)) next = { ...next, children: t(String(children)) };
  else if (Array.isArray(children)) next = { ...next, children: texts(children) as ReactNode };
  return next;
}

const inGujarati = () => useLang.getState().lang === 'gu';

export const jsx = (type: ElementType, props: Props, key?: string) => reactJsx(type, inGujarati() ? translated(type, props) : props, key);
export const jsxs = (type: ElementType, props: Props, key?: string) => reactJsxs(type, inGujarati() ? translated(type, props) : props, key);
