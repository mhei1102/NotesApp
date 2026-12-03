/** Desktop drag of library items (HTML5 drag and drop; no touch drag). */
import { useState } from 'react';

export const ITEMS_MIME = 'application/x-notesapp-items';

/** Props for a draggable card; `keys()` = what moves (the selection when the card is in it). */
export function dragSource(keys: () => string[]) {
  return {
    draggable: true,
    onDragStart(e: React.DragEvent) {
      e.dataTransfer.setData(ITEMS_MIME, JSON.stringify(keys()));
      e.dataTransfer.effectAllowed = 'move';
    },
  };
}

const carries = (e: React.DragEvent) => e.dataTransfer.types.includes(ITEMS_MIME);

/** Drop target for dragged items; `over` while something hovers it. */
export function useDropTarget(onItems?: (keys: string[]) => void) {
  const [over, setOver] = useState(false);
  if (!onItems) return { over: false, props: {} };
  return {
    over,
    props: {
      onDragOver(e: React.DragEvent) { if (carries(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(true); } },
      onDragLeave() { setOver(false); },
      onDrop(e: React.DragEvent) {
        if (!carries(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        try { onItems(JSON.parse(e.dataTransfer.getData(ITEMS_MIME)) as string[]); } catch { /* foreign data */ }
      },
    },
  };
}
