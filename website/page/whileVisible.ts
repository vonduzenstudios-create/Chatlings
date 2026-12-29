/** Does something now and then again and again. A page nobody is looking at stays quiet, and catches up when they come back. */
export function whileVisible(every: number, look: (stopped: () => boolean) => Promise<void>): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let busy = false;
  const again = async () => {
    clearTimeout(timer);
    if (busy) return;
    busy = true;
    await look(() => stopped);
    busy = false;
    if (!stopped && !document.hidden) timer = setTimeout(again, every);
  };
  const wake = () => void (document.hidden ? clearTimeout(timer) : again());
  document.addEventListener('visibilitychange', wake);
  // Not before the caller has the function that stops it.
  timer = setTimeout(again);
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
  };
}
