import { createRoot } from 'react-dom/client';
import { Scanner } from './admin/Scanner';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element was not found');

createRoot(rootElement).render(
  <Scanner portal="usher" />
);
