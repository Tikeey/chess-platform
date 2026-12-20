// Small line icons drawn with the current text color. Always decorative.
const PATHS = {
  home: "M3 11L12 3 21 11V21H15V14H9V21H3Z",
  classes: "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
  assignments: "M4 3H20V21H4ZM8 8H16M8 12H16M8 16H13",
  puzzles: "M3 3H21V21H3ZM3 12H21M12 3V21M5 5H10V10H5ZM14 14H19V19H14Z",
  leaderboard: "M6 3H18V9Q18 15 12 15Q6 15 6 9ZM6 5H2Q2 11 7 11M18 5H22Q22 11 17 11M12 15V20M7 21H17",
  admin: "M12 3L20 6V11Q20 18 12 21Q4 18 4 11V6ZM8.5 12L11 14.5 15.5 9.5",
  search: "M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21",
  arrow: "M4 12H20M14 6L20 12 14 18",
  right: "M9 6L15 12 9 18",
  clock: "M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M12 6V12L16 14",
};

export default function Icon({ name }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
