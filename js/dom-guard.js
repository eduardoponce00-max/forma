// The DOM turns null/undefined/false passed to append()/replaceChildren() into the
// literal text "null"/"undefined"/"false". Views pass optional parts as `cond ? el : null`,
// so drop those values globally. Imported first by app.js.
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const name of ['append', 'prepend', 'replaceChildren']) {
    const orig = proto[name];
    if (typeof orig !== 'function') continue;
    proto[name] = function (...nodes) {
      return orig.apply(this, nodes.filter((n) => n != null && n !== false));
    };
  }
}
