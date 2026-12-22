import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/axios";
import { errorMessage } from "../utils/format";

// Loads `path` and reloads when it changes. Pass null to skip loading.
export default function useApi(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(path));
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!path) return;
    const request = ++latest.current;
    setLoading(true);
    setError("");

    try {
      const response = await api.get(path);
      // Ignore a slow reply for a filter the user has already changed.
      if (request === latest.current) setData(response.data);
    } catch (err) {
      if (request === latest.current) {
        setData(null);
        setError(errorMessage(err, "Could not load this page. Is the server running?"));
      }
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  return { data, error, loading, reload };
}
