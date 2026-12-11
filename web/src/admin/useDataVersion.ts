import { useEffect, useState } from 'react';

/** Re-renders the caller when business data changes, including from a panel opened over the page. */
export function useDataVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion(current => current + 1);
    window.addEventListener('sdm:data-change', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('sdm:data-change', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);
  return version;
}
