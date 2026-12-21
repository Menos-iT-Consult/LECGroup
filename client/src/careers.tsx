import { createRoot } from 'react-dom/client';
import { CareersPage } from './public/CareersPage';
import './styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element was not found');
createRoot(rootElement).render(<CareersPage />);
