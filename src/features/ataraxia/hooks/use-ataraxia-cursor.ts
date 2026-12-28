import { useState } from "react";

export function useAtaraxiaCursor() {
  const [history, setHistory] = useState<string[]>([]);

  return {
    cursor: history.at(-1),
    previous: () => setHistory((current) => current.slice(0, -1)),
    next: (cursor: string) => setHistory((current) => [...current, cursor]),
    reset: () => setHistory([]),
  };
}
