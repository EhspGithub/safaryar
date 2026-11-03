import { h, render } from 'preact';
import '@fontsource/lalezar/arabic-400.css';
import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/vazirmatn/arabic-500.css';
import '@fontsource/vazirmatn/arabic-700.css';
import '@fontsource/vazirmatn/latin-400.css';
import './styles.css';
import { App } from './ui/App.jsx';
render(<App />, document.getElementById('app'));
