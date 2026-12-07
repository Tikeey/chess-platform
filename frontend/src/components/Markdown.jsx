import { Chess } from "chess.js";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";

import ChessBoard from "./ChessBoard.jsx";

function FenDiagram({ fen }) {
  const { t } = useTranslation();
  let position = null;
  try {
    position = new Chess(fen.trim());
  } catch {
    // Invalid FEN shows a placeholder, never a crash (CLAUDE.md 6.2).
  }
  if (!position) {
    return <p className="fen-error">{t("lessons.badFen", { fen: fen.trim() })}</p>;
  }
  // Like a book diagram: White always at the bottom, the caption says who moves.
  const toMove = position.turn() === "w" ? "white" : "black";
  return (
    <figure className="diagram">
      <ChessBoard fen={position.fen()} />
      <figcaption className="muted small">
        {t(`lessons.toMove.${toMove}`)}
      </figcaption>
    </figure>
  );
}

// Lesson content. react-markdown does not render raw HTML, so content is safe;
// a ```fen block becomes a static board diagram.
const COMPONENTS = {
  pre({ node, children }) {
    const code = node?.children?.[0];
    const classes = code?.properties?.className ?? [];
    if (code?.tagName === "code" && classes.includes("language-fen")) {
      const text = code.children.map((child) => child.value ?? "").join("");
      return <FenDiagram fen={text} />;
    }
    return <pre>{children}</pre>;
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  },
};

export default function Markdown({ children }) {
  return (
    <div className="markdown">
      <ReactMarkdown components={COMPONENTS}>{children ?? ""}</ReactMarkdown>
    </div>
  );
}
