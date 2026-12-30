import '../fonts';
import '../styles.css';
import './admin.css';
import { render } from 'preact';
import { Admin } from './Admin';
import { HttpDesk } from './desk';

render(<Admin desk={new HttpDesk()} />, document.getElementById('app')!);
