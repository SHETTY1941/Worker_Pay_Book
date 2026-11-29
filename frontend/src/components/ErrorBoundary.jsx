import { Component } from 'react';

/** Shows a recovery message instead of a blank screen if a page crashes. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { message, reloadLabel } = this.props;
    return (
      <div className="state-view state-error" role="alert">
        <p>{message || 'This page could not be shown because of an unexpected error.'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
          {reloadLabel || 'Reload page'}
        </button>
      </div>
    );
  }
}
