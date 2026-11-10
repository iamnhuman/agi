import {createRoot} from 'react-dom/client';
import Workspace from './workspace';
import '@/app/globals.css';
import '@/app/archive-hardware.css';
createRoot(document.getElementById('root')!).render(<Workspace/>);
