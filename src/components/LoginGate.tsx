/**
 * src/components/LoginGate.tsx
 *
 * Shows a "Sign in with Google" screen until the proxy confirms the account
 * is on the allowed list, then renders the app.
 * Renders the app directly when sign-in is not configured (dev).
 */
import React, { useEffect, useRef } from 'react';
import { AUTH_ENABLED, GOOGLE_CLIENT_ID } from '@/config/auth';
import { useGoogleAuth } from '@/hooks/useGoogleAuth';

const GOOGLE_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

/** The parts of Google Identity Services we use */
interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, string>) => void;
  disableAutoSelect: () => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

interface LoginGateProps {
  children: React.ReactNode;
  /** Overridable for tests — defaults to the build-time configuration */
  enabled?: boolean;
  clientId?: string;
}

export function LoginGate({
  children,
  enabled = AUTH_ENABLED,
  clientId = GOOGLE_CLIENT_ID,
}: LoginGateProps): React.ReactElement {
  if (!enabled) return <>{children}</>;
  return <GoogleLoginGate clientId={clientId}>{children}</GoogleLoginGate>;
}

function GoogleLoginGate({
  children,
  clientId,
}: {
  children: React.ReactNode;
  clientId: string;
}): React.ReactElement {
  const { status, email, signIn, signOut } = useGoogleAuth();
  const buttonRef = useRef<HTMLDivElement>(null);
  const showButton = status !== 'allowed' && status !== 'checking';

  // Load Google Identity Services and draw its button whenever the sign-in screen is shown
  useEffect(() => {
    if (!showButton) return;

    const renderButton = () => {
      const id = window.google?.accounts.id;
      if (!id || !buttonRef.current) return;
      id.initialize({
        client_id: clientId,
        callback: (response) => void signIn(response.credential),
        auto_select: true,
      });
      id.renderButton(buttonRef.current, { theme: 'outline', size: 'large', locale: 'fr' });
    };

    if (window.google) {
      renderButton();
      return;
    }
    let script = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT_URL}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GOOGLE_SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', renderButton);
    return () => script.removeEventListener('load', renderButton);
  }, [showButton, clientId, signIn]);

  const handleSignOut = () => {
    // Otherwise Google would sign the same account straight back in
    window.google?.accounts.id.disableAutoSelect();
    signOut();
  };

  if (status === 'allowed') {
    return (
      <>
        {children}
        <footer className="max-w-7xl mx-auto px-6 pb-6 text-xs text-gray-400 flex items-center gap-2">
          <span>Connecté : {email}</span>
          <button onClick={handleSignOut} className="underline hover:text-gray-600">
            Se déconnecter
          </button>
        </footer>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm w-full max-w-sm p-8 text-center space-y-5">
        <div className="text-4xl">⚡</div>
        <h1 className="text-xl font-semibold text-gray-900">prixElek</h1>

        {status === 'checking' && <p className="text-sm text-gray-500">Vérification du compte…</p>}

        {status === 'signedOut' && (
          <p className="text-sm text-gray-500">Connectez-vous pour accéder au comparateur.</p>
        )}

        {status === 'denied' && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            Ce compte Google n'est pas autorisé. Demandez l'accès à l'administrateur ou essayez un
            autre compte.
          </p>
        )}

        {status === 'error' && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
            Impossible de vérifier le compte pour le moment. Réessayez.
          </p>
        )}

        {showButton && <div ref={buttonRef} className="flex justify-center" />}
      </div>
    </div>
  );
}
