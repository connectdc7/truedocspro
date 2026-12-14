import { Component } from 'react'

// Shows a friendly message instead of a blank white page if something crashes while the page is drawing.
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('Page crashed:', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div style={{ maxWidth: 480, margin: '15vh auto', padding: '0 24px', fontFamily: 'sans-serif', color: '#0F1B33', textAlign: 'center' }}>
        <h1 style={{ fontFamily: 'Georgia, serif', fontSize: 28 }}>Something went wrong</h1>
        <p style={{ marginTop: 12, lineHeight: 1.6 }}>
          The page could not load. Please reload it. If it keeps happening, email info@truedocpros.com and we will help right away.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ marginTop: 20, background: '#0F1B33', color: '#fff', border: 0, borderRadius: 999, padding: '10px 24px', fontSize: 15, cursor: 'pointer' }}
        >
          Reload the page
        </button>
      </div>
    )
  }
}
