import React from 'react';

export function Test() {
  return (
    <div style={{ padding: '20px', color: 'white', backgroundColor: '#333' }}>
      <h1>React App is Loading!</h1>
      <p>If you can see this, React is working.</p>
      <p>Timestamp: {new Date().toISOString()}</p>
    </div>
  );
}