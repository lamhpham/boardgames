import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@fontsource/chakra-petch/700.css';
import './style.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Prototype } from './prototype/Prototype';

// PROTOTYPE, throwaway: /prototype shows the new games. It needs no server.
const prototype = import.meta.env.DEV && location.pathname === '/prototype';
createRoot(document.getElementById('root')!).render(prototype ? <Prototype /> : <App />);
