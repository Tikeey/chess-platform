import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { api } from "../api/client.js";
import { describeError } from "../api/errors.js";

// Asks the server for an untried puzzle near the user's rating and opens it.
export default function useNextPuzzle() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [state, setState] = useState({ busy: false, errors: [], none: false });

  const goNext = useCallback(async () => {
    setState({ busy: true, errors: [], none: false });
    try {
      const { task } = await api("/puzzles/next/");
      setState({ busy: false, errors: [], none: !task });
      if (task) navigate(`/puzzles/${task.id}`);
    } catch (error) {
      setState({ busy: false, errors: describeError(error, t).form, none: false });
    }
  }, [navigate, t]);

  return { ...state, goNext };
}
