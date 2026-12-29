// A browser's translator, and some extensions, put their own elements in place of the page's texts.
// React then can't find a text it wants to take away, and the whole page stops. index.html asks
// translators to leave the site alone, as it has Gujarati of its own; this is for those that don't listen.
const { removeChild, insertBefore } = Node.prototype;

Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
  if (child.parentNode === this) return removeChild.call(this, child) as T;
  child.parentNode?.removeChild(child);
  return child;
};

Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, before: Node | null): T {
  return insertBefore.call(this, node, before?.parentNode === this ? before : null) as T;
};
