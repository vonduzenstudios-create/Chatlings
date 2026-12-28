import './fonts';
import './styles.css';
import { render } from 'preact';
import { App } from './App';

/** Each build carries only the backend it needs. */
const backend =
  import.meta.env.MODE === 'demo'
    ? new (await import('./backend/demo')).DemoBackend()
    : import.meta.env.MODE === 'online'
    ? new (await import('./backend/online')).OnlineBackend()
    : new (await import('./backend/http')).HttpBackend();

render(<App backend={backend} />, document.getElementById('app')!);
