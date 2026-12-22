'use client';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { useUiStore } from '@/lib/stores/ui-store';

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function NativeGuards() {
  const setOnline = useUiStore((s) => s.setOnline);

  useEffect(() => {
    const applyOverscroll = (online: boolean) => {
      const val = online ? 'auto' : 'contain';
      document.documentElement.style.overscrollBehaviorY = val;
      document.body.style.overscrollBehaviorY = val;
    };

    setOnline(navigator.onLine);
    applyOverscroll(navigator.onLine);

    const onOnline = () => {
      setOnline(true);
      applyOverscroll(true);
    };
    const onOffline = () => {
      setOnline(false);
      applyOverscroll(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!navigator.onLine && (e.key === 'F5' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'r'))) {
        e.preventDefault();
        toast.warning('No internet connection — refresh disabled');
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('keydown', onKeyDown);

    const prevent = (e: Event) => e.preventDefault();
    const onContext = (e: Event) => {
      if (!isEditable(e.target)) e.preventDefault();
    };
    const onCopy = (e: Event) => {
      if (!isEditable(e.target)) e.preventDefault();
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    let lastTouchEnd = 0;
    const onTouchEnd = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd < 300 && !isEditable(e.target)) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    document.addEventListener('gesturestart', prevent);
    document.addEventListener('gesturechange', prevent);
    document.addEventListener('contextmenu', onContext);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCopy);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: false });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('gesturestart', prevent);
      document.removeEventListener('gesturechange', prevent);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCopy);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, [setOnline]);

  return null;
}
