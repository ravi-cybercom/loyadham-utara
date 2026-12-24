/** Prints one part of the page (marked data-part), or all of it. */
export function print(part?: string) {
  const root = document.documentElement;
  const chosen = part ? document.querySelector(`[data-part="${part}"]`) : null;
  if (chosen) {
    root.classList.add('print-part');
    chosen.classList.add('printing');
  }
  window.addEventListener('afterprint', () => {
    root.classList.remove('print-part');
    chosen?.classList.remove('printing');
  }, { once: true });
  window.print();
}
