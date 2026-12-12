import {createRoot} from 'react-dom/client';
import Workspace from './workspace';
import '@/app/globals.css';
import '@/app/archive-hardware.css';
import '@/app/cabinet-environment.css';
import '@/app/video-console.css';
import '@/app/archive-ui.css';
import '@/app/hero-media.css';
createRoot(document.getElementById('root')!).render(<Workspace admin/>);
