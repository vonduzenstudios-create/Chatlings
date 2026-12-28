import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import './styles.css';
import { render } from 'preact';
import { App } from './App';

/** The demo build runs a pretend town in the page, so it leaves the server code out and the town in. */
const backend =
  import.meta.env.MODE === 'demo'
    ? new (await import('./backend/demo')).DemoBackend()
    : new (await import('./backend/http')).HttpBackend();

render(<App backend={backend} />, document.getElementById('app')!);
