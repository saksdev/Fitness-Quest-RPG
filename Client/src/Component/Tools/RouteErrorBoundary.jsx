import React from 'react';

class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Route rendering error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rpg-page" style={{ paddingTop: '2rem' }}>
          <div className="rpg-state-card rpg-state-error" role="alert">
            <h2 className="rpg-state-title">Something went wrong loading this view</h2>
            <p className="rpg-state-text">
              Please reload the page or try navigating back.
            </p>
            <button
              type="button"
              className="rpg-btn rpg-btn-secondary"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default RouteErrorBoundary;
