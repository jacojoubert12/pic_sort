import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { Test } from './Test'
import { ErrorBoundary } from './ErrorBoundary'
import './index.css'

// Temporarily show test component to debug
const ShowTest = false;

console.log('Main.tsx loading...');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {ShowTest ? <Test /> : <App />}
  </ErrorBoundary>
)