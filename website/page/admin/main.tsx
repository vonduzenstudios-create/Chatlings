import '../fonts';
import '../styles.css';
import './admin.css';
import { render } from 'preact';
import { Admin } from './Admin';
import { HttpDesk } from './desk';

const desk = import.meta.env.MODE === 'online' ? new (await import('./online')).OnlineDesk() : new HttpDesk();

render(<Admin desk={desk} />, document.getElementById('app')!);
