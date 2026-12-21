import './style.css';
import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App.tsx';

// Public pages arrive already written (prerender.mjs) and only come to life here.
const root = document.getElementById('root')!;
if (root.firstElementChild) hydrateRoot(root, <App/>);
else createRoot(root).render(<App/>);
