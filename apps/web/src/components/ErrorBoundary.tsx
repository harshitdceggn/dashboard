import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// A financial dashboard should never show a blank white screen because one
// chart threw on unexpected data - this catches render errors and keeps
// the rest of the shell (nav, etc.) usable, with a way to recover.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="card" style={{ margin: '2rem', textAlign: 'center', padding: '3rem' }}>
          <AlertTriangle size={32} className="text-danger" style={{ marginBottom: '1rem' }} />
          <div className="card-title" style={{ marginBottom: '0.5rem' }}>Something went wrong loading this view</div>
          <p className="text-muted" style={{ marginBottom: '1rem' }}>{this.state.error.message}</p>
          <button className="btn btn-outline" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
