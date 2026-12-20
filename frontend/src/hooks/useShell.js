import { useLocation } from "react-router-dom";

import useMediaQuery, { COMPACT } from "./useMediaQuery.js";

// Below this width the side rail would leave too little room for the page.
const RAIL_COMPACT = "(max-width: 1023px)";

// Pages that need the whole window: the board, the admin panel with its own side menu,
// results tables and editors. They keep the top header.
const FULL_WIDTH = [
  /^\/puzzles\/[^/]+\/?$/,
  /^\/puzzles\/mine\/[^/]+/,
  /^\/admin(\/|$)/,
  /^\/assignments\/[^/]+/,
  /\/(new|edit)\/?$/,
];

// Which frame the page gets: `rail` (side navigation and a toolbar), a classic top
// header, or either of them folded into a menu (`compact`).
export default function useShell(user) {
  const { pathname } = useLocation();
  const wantsRail = Boolean(user) && !FULL_WIDTH.some((route) => route.test(pathname));
  const narrow = useMediaQuery(COMPACT);
  const narrowForRail = useMediaQuery(RAIL_COMPACT);
  const compact = wantsRail ? narrowForRail : narrow;
  return { compact, rail: wantsRail && !compact };
}
