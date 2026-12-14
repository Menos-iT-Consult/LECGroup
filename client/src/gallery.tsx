import { createRoot } from 'react-dom/client';
import { GalleryPage } from './public/GalleryPage';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element was not found');
createRoot(rootElement).render(<GalleryPage />);
