// The same, for `npm run dev`
import type { ElementType } from 'react';
import { jsx, jsxs, Fragment } from './jsx-runtime';

export { Fragment };
export const jsxDEV = (type: ElementType, props: Record<string, unknown>, key: string | undefined, many: boolean) => (many ? jsxs : jsx)(type, props, key);
