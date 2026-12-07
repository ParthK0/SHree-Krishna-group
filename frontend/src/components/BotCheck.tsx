import React, { useEffect, useId, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';
import { TURNSTILE_SITE_KEY } from '../lib/botProtection';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'compact' | 'flexible';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';

function ensureTurnstileScript(onLoad: () => void) {
  if (window.turnstile) {
    onLoad();
    return;
  }

  let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  script.addEventListener('load', onLoad, { once: true });
}

interface BotCheckProps {
  honeypot: string;
  onHoneypotChange: (value: string) => void;
  onTokenChange: (token: string) => void;
  error?: string;
  resetKey?: number;
  className?: string;
}

/**
 * Renders an invisible honeypot field and (when VITE_TURNSTILE_SITE_KEY is set)
 * the Cloudflare Turnstile human verification widget.
 */
export const BotCheck: React.FC<BotCheckProps> = ({
  honeypot,
  onHoneypotChange,
  onTokenChange,
  error,
  resetKey = 0,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  onTokenChangeRef.current = onTokenChange;
  const hpId = useId();

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !containerRef.current) return;

    let cancelled = false;

    ensureTurnstileScript(() => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) return;

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'light',
        size: 'flexible',
        callback: (token: string) => onTokenChangeRef.current(token),
        'expired-callback': () => onTokenChangeRef.current(''),
        'error-callback': () => onTokenChangeRef.current(''),
      });
    });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (resetKey > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetKey]);

  return (
    <div className={className}>
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
      >
        <label htmlFor={hpId}>Website</label>
        <input
          id={hpId}
          name="_hp_website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => onHoneypotChange(e.target.value)}
        />
      </div>

      {TURNSTILE_SITE_KEY ? (
        <div className="space-y-1.5">
          <div ref={containerRef} className="min-h-[65px]" />
          {error && (
            <p className="text-xs font-semibold text-red-600 font-['Manrope']">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[11px] text-[#4A554C] font-['Manrope']">
          <ShieldCheck size={14} className="text-[#0B3A66] shrink-0" />
          <span>Protected by anti-spam &amp; automated bot verification</span>
        </div>
      )}
    </div>
  );
};
