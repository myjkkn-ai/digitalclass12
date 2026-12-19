import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './pwa/register-service-worker'

createRoot(document.getElementById("root")!).render(<App />);
