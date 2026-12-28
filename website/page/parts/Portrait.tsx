import { useEffect, useRef, useState } from 'preact/hooks';
import { Stage, type Look } from '../scene/stage';

/** The character in 3D. Drag to turn them round. */
export function Portrait({ look, label }: { look: Look; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    try {
      stage.current = new Stage(canvas.current!);
    } catch {
      setFailed(true);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => stage.current?.show(look));

  if (failed) return <p class="portrait no-3d">This browser cannot draw the 3D character. Everything else on the page still works.</p>;
  return <canvas ref={canvas} class={look.close ? 'portrait close' : 'portrait'} role="img" aria-label={label} />;
}
