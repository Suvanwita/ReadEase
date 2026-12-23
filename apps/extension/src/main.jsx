import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Popup from './popup/Popup.jsx';
import Options from './options/Options.jsx';
import './styles/index.css';

const rootElement = document.getElementById('root');
const view = rootElement?.dataset.view || 'popup';

createRoot(rootElement).render(
  <StrictMode>
    {view === 'options' ? <Options /> : <Popup />}
  </StrictMode>
);
