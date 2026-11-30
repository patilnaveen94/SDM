import React, { useEffect, useState } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const isAppleMobile = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const AdminInstallButton: React.FC = () => {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [installError, setInstallError] = useState('');
  const [isStandalone, setIsStandalone] = useState(false);
  const appleMobile = isAppleMobile();

  useEffect(() => {
    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const updateStandalone = () => {
      setIsStandalone(standaloneQuery.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    };
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    updateStandalone();
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstall = async () => {
    setInstallError('');
    if (!installPrompt) {
      setShowInstructions(current => !current);
      return;
    }

    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : 'Unable to start app installation.');
    }
  };

  if (isStandalone || (!installPrompt && !appleMobile)) return null;

  return (
    <section className="mb-5 flex flex-col gap-3 rounded-2xl border border-cyan-300/15 bg-cyan-300/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-white">Use SDM Admin like an app</p>
        <p className="mt-1 text-xs leading-5 text-gray-400">
          Add the admin workspace to your home screen for quick access on your phone.
        </p>
        {showInstructions && appleMobile && (
          <p className="mt-2 text-xs leading-5 text-cyan-200">
            In Safari, tap Share, then choose “Add to Home Screen”.
          </p>
        )}
        {installError && <p role="alert" className="mt-2 text-xs text-red-300">{installError}</p>}
      </div>
      <button
        type="button"
        onClick={handleInstall}
        aria-expanded={appleMobile ? showInstructions : undefined}
        className="shrink-0 rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/15"
      >
        {appleMobile ? 'How to install' : 'Install app'}
      </button>
    </section>
  );
};
