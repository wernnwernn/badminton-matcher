import { useCallback, useEffect, useState } from 'react';
import { WelcomePage } from './pages/WelcomePage';
import { RoomPage } from './pages/RoomPage';
import { SystemPage } from './pages/SystemPage';

function getRoomIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/room\/([A-Za-z0-9]+)\/?$/);
  return match ? match[1].toUpperCase() : null;
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setPathname(window.location.pathname);
  }, []);

  if (/^\/system\/?$/i.test(pathname)) {
    return <SystemPage onNavigate={navigate} />;
  }

  const roomId = getRoomIdFromPath(pathname);
  return roomId ? (
    <RoomPage roomId={roomId} onNavigate={navigate} />
  ) : (
    <WelcomePage onNavigate={navigate} />
  );
}
