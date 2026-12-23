import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@fontsource/chakra-petch/700.css';
import { createRoot } from 'react-dom/client';
import './style.css';
import { App } from './App';
import { Prototype } from './prototype/Prototype';

// PROTOTYPE, throwaway: /prototype shows the Tien Len Hand. It needs no server.
const prototype = import.meta.env.DEV && location.pathname === '/prototype';
createRoot(document.getElementById('root')!).render(prototype ? <Prototype /> : <App />);
