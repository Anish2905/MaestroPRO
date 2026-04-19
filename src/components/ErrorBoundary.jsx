import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '24px', textAlign: 'center', marginTop: '40px' }}>
          <h2 style={{ color: 'var(--red)', marginBottom: '8px' }}>Something went wrong.</h2>
          <p style={{ color: 'var(--muted)', fontSize: '14px', marginBottom: '16px' }}>
            We've encountered an unexpected error. Please refresh the app.
          </p>
          <button className="btn btn-accent" onClick={() => window.location.reload()}>
            ↻ Reload App
          </button>
          
          <details style={{ marginTop: '24px', textAlign: 'left', background: 'var(--card)', padding: '12px', borderRadius: '8px', fontSize: '11px', color: 'var(--muted)', whiteSpace: 'pre-wrap' }}>
            <summary style={{ cursor: 'pointer', outline: 'none' }}>Technical Details</summary>
            {this.state.error?.toString()}
          </details>
        </div>
      );
    }

    return this.props.children; 
  }
}
