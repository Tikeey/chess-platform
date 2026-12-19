import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";

// Opens the next puzzle. By default the server picks an untried one near the user's
// rating; with a lesson or an assignment it is the next unsolved puzzle of that set.
// `message` is an i18n key for "there is nothing next", or null.
export default function useNextPuzzle({ lesson = null, assignment = null, after = null } = {}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [state, setState] = useState({ busy: false, errors: [], message: null });

  const goNext = useCallback(async () => {
    const set = lesson ? { lesson } : assignment ? { assignment } : null;
    const query = set ? `?${new URLSearchParams({ ...set, ...(after && { after }) })}` : "";
    setState({ busy: true, errors: [], message: null });
    try {
      const { task, all_solved: allSolved } = await api(`/puzzles/next/${query}`);
      const nothing = !set ? "puzzles.allTried" : allSolved ? "puzzles.setSolved" : "puzzles.setOnlyThis";
      setState({ busy: false, errors: [], message: task ? null : nothing });
      if (task) navigate(`/puzzles/${task.id}${set ? `?${new URLSearchParams(set)}` : ""}`);
    } catch (error) {
      setState({ busy: false, errors: describeError(error, t).form, message: null });
    }
  }, [navigate, t, lesson, assignment, after]);

  return { ...state, goNext };
}
