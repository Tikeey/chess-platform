import { useLayoutEffect, useState } from "react";

const BOTTOM_GAP = 12;

// How tall the board can be without leaving the window: the window height less what is
// above the board. The header wraps and the warning over the board takes one to several
// lines depending on the language, the name and the width, so CSS cannot know this.
// Returns a callback ref for the board's wrapper. The room only shrinks while the window
// and `key` stay the same: the board must not grow once the warning goes away mid-puzzle.
export default function useBoardRoom(key) {
  const [wrapper, setWrapper] = useState(null);

  useLayoutEffect(() => {
    if (!wrapper) return undefined;
    let size = "";
    let room = Infinity;
    const fit = () => {
      const board = wrapper.querySelector(".board");
      if (!board) return;
      const now = `${window.innerWidth}x${window.innerHeight}`;
      if (now !== size) {
        size = now;
        room = Infinity;
      }
      const top = board.getBoundingClientRect().top + window.scrollY;
      room = Math.min(room, Math.floor(window.innerHeight - top - BOTTOM_GAP));
      wrapper.parentElement.style.setProperty("--board-room", `${room}px`);
    };
    // Anything that moves the board (header, warning, fonts) also resizes the page.
    const observer = new ResizeObserver(fit);
    observer.observe(document.body);
    window.addEventListener("resize", fit);
    fit();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [wrapper, key]);

  return setWrapper;
}
