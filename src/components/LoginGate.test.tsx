/**
 * src/components/LoginGate.test.tsx
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { LoginGate } from './LoginGate';
import type { AuthStatus, UseGoogleAuthReturn } from '@/hooks/useGoogleAuth';

const auth: UseGoogleAuthReturn = {
  status: 'signedOut',
  email: null,
  signIn: vi.fn(async () => undefined),
  signOut: vi.fn(),
};
vi.mock('@/hooks/useGoogleAuth', () => ({ useGoogleAuth: () => auth }));

function setAuth(status: AuthStatus, email: string | null = null) {
  auth.status = status;
  auth.email = email;
}

function installGoogle() {
  const id = { initialize: vi.fn(), renderButton: vi.fn(), disableAutoSelect: vi.fn() };
  window.google = { accounts: { id } };
  return id;
}

const gate = (
  <LoginGate enabled clientId="client-1">
    <p>app content</p>
  </LoginGate>
);

beforeEach(() => {
  vi.clearAllMocks();
  setAuth('signedOut');
});
afterEach(() => {
  delete window.google;
  document.head.querySelectorAll('script').forEach((s) => s.remove());
});

describe('LoginGate', () => {
  it('renders the app directly when sign-in is not configured', () => {
    render(
      <LoginGate enabled={false}>
        <p>app content</p>
      </LoginGate>
    );
    expect(screen.getByText('app content')).toBeInTheDocument();
  });

  it('hides the app and draws the Google button when signed out', () => {
    const id = installGoogle();
    render(gate);
    expect(screen.queryByText('app content')).not.toBeInTheDocument();
    expect(screen.getByText(/Connectez-vous/)).toBeInTheDocument();
    expect(id.initialize).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'client-1', auto_select: true })
    );
    expect(id.renderButton).toHaveBeenCalledOnce();
  });

  it('passes the Google credential to signIn', () => {
    const id = installGoogle();
    render(gate);
    id.initialize.mock.calls[0][0].callback({ credential: 'tok' });
    expect(auth.signIn).toHaveBeenCalledWith('tok');
  });

  it('loads the Google script once, then draws the button when it arrives', () => {
    const { unmount } = render(gate);
    const scripts = () => document.head.querySelectorAll('script[src*="accounts.google.com"]');
    expect(scripts()).toHaveLength(1);
    unmount();
    render(gate); // second mount reuses the same script tag
    expect(scripts()).toHaveLength(1);

    const id = installGoogle();
    act(() => {
      scripts()[0].dispatchEvent(new Event('load'));
    });
    expect(id.renderButton).toHaveBeenCalledOnce();
  });

  it('does nothing if the script loads without exposing google', () => {
    render(gate);
    const script = document.head.querySelector('script[src*="accounts.google.com"]')!;
    expect(() => script.dispatchEvent(new Event('load'))).not.toThrow();
  });

  it('shows a waiting message without the button while checking', () => {
    const id = installGoogle();
    setAuth('checking');
    render(gate);
    expect(screen.getByText(/Vérification du compte/)).toBeInTheDocument();
    expect(id.renderButton).not.toHaveBeenCalled();
  });

  it('explains when the account is not allowed, and when the check failed', () => {
    installGoogle();
    setAuth('denied');
    const { unmount } = render(gate);
    expect(screen.getByText(/n'est pas autorisé/)).toBeInTheDocument();
    unmount();
    setAuth('error');
    render(gate);
    expect(screen.getByText(/Impossible de vérifier/)).toBeInTheDocument();
  });

  it('renders the app with the account and a sign-out link once allowed', () => {
    const id = installGoogle();
    setAuth('allowed', 'alice@example.com');
    render(gate);
    expect(screen.getByText('app content')).toBeInTheDocument();
    expect(screen.getByText(/alice@example.com/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Se déconnecter/ }));
    expect(id.disableAutoSelect).toHaveBeenCalledOnce();
    expect(auth.signOut).toHaveBeenCalledOnce();
  });

  it('signs out even if the Google script is unavailable', () => {
    setAuth('allowed', 'a@b.c');
    render(gate);
    fireEvent.click(screen.getByRole('button', { name: /Se déconnecter/ }));
    expect(auth.signOut).toHaveBeenCalledOnce();
  });
});
