import { createRoot } from 'react-dom/client';
import { PolicyPage } from './App';
import './styles.css';
const root = document.getElementById('root');
if (!root) throw new Error('Root element was not found');
createRoot(root).render(<PolicyPage terms />);
