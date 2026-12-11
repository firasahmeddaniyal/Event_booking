import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { setStoredToken } from '../api/client';
import { App } from '../App';

describe('App routing & entry', () => {
  beforeEach(() => {
    setStoredToken(null);
    window.history.pushState({}, '', '/');
  });

  it('redirects unauthenticated visitors to Sign in screen', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Sign in to EventPass/i }),
    ).toBeInTheDocument();
  });

  it('renders 404 page for unknown paths', async () => {
    window.history.pushState({}, '', '/non-existent-route');
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Page not found/i })).toBeInTheDocument();
  });
});
