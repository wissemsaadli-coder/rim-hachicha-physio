import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isServerUp } from '../lib/api';
import { Spinner } from './ui/Spinner';

/** A server that is awake answers well within this; only then is the notice worth showing. */
const NOTICE_AFTER_MS = 2500;
const RETRY_MS = 3000;
/** Shorter than the 15 minutes after which free hosts put a server to sleep. */
const KEEP_AWAKE_MS = 10 * 60 * 1000;

/**
 * For demos on a free host that stops the API when nobody uses it. Holds the app
 * until the server answers, then keeps it awake while the page is being looked at,
 * and covers the page again if the server fell asleep in the meantime.
 */
export function ServerWakeGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [started, setStarted] = useState(false);
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let checking = false;

    const check = async () => {
      if (checking || document.hidden) return;
      checking = true;
      const notice = setTimeout(() => setWaking(true), NOTICE_AFTER_MS);
      signal.addEventListener('abort', () => clearTimeout(notice), { once: true });
      while (!signal.aborted && !(await isServerUp(signal))) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
      clearTimeout(notice);
      checking = false;
      if (signal.aborted) return;
      setWaking(false);
      setStarted(true);
    };

    const recheck = () => void check();
    recheck();
    const timer = setInterval(recheck, KEEP_AWAKE_MS);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, []);

  return (
    <>
      {started && children}
      {waking && (
        <div role="status" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-white p-6 text-center">
          <Spinner className="size-8 text-brand-700" />
          <p className="text-lg font-semibold text-slate-900">{t('wake.title')}</p>
          <p className="max-w-sm text-slate-700">{t('wake.text')}</p>
        </div>
      )}
    </>
  );
}
