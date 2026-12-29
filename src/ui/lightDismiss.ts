/**
 * Schließt ein modales <dialog>, wenn man daneben auf die Seite (den abgedunkelten
 * Hintergrund) tippt. Zählt nur, wenn der Druck auch außerhalb begonnen hat, damit
 * z. B. ein Markieren von Text im Dialog ihn nicht versehentlich schließt.
 */
export function lightDismiss(dialog: HTMLDialogElement) {
  let startedOutside = false;
  const outside = (e: MouseEvent) => {
    if (e.target !== dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  const down = (e: PointerEvent) => (startedOutside = outside(e));
  const click = (e: MouseEvent) => {
    // detail 0: per Tastatur ausgelöster Klick, hat keine echten Koordinaten
    if (startedOutside && e.detail > 0 && outside(e)) dialog.close();
    startedOutside = false;
  };
  dialog.addEventListener('pointerdown', down);
  dialog.addEventListener('click', click);
  return () => {
    dialog.removeEventListener('pointerdown', down);
    dialog.removeEventListener('click', click);
  };
}
