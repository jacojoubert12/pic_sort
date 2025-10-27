import { useEffect } from 'react';
import { useStore } from '@/store';
import { settingsApi } from '@/services/api';

// Tab components
import { ExplorerTab } from '@/components/ExplorerTab';
import { CompareTab } from '@/components/CompareTab';
import { ResultsTab } from '@/components/ResultsTab';
import { GenerateTab } from '@/components/GenerateTab';
import { SettingsTab } from '@/components/SettingsTab';
import { TrashTab } from '@/components/TrashTab';

function App() {
  const { activeTab, setActiveTab, setSettings } = useStore();

  // Load settings on startup
  useEffect(() => {
    settingsApi.getSettings()
      .then(setSettings)
      .catch(console.error);
  }, [setSettings]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle when not in input fields
      if ((e.target as HTMLElement).tagName === 'INPUT' ||
          (e.target as HTMLElement).tagName === 'TEXTAREA') {
        return;
      }

      switch (e.key) {
        case '1':
          setActiveTab('compare');
          break;
        case '2':
          setActiveTab('results');
          break;
        case '3':
          setActiveTab('explorer');
          break;
        case '4':
          setActiveTab('generate');
          break;
        case '5':
          setActiveTab('settings');
          break;
        case '6':
          setActiveTab('trash');
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [setActiveTab]);

  return (
    <div className="min-h-screen bg-dark-bg text-white">
      <div className="container mx-auto max-w-7xl px-2 sm:px-4">
        {/* Tab Navigation */}
        <div className="bg-dark-surface rounded-lg p-1 mb-2 sm:mb-4 overflow-x-auto">
          <div className="flex gap-1 min-w-min sm:min-w-full">
            {[
              { id: 'compare', label: 'Compare', shortLabel: '1' },
              { id: 'explorer', label: 'Explorer', shortLabel: '3' },
              { id: 'results', label: 'Results', shortLabel: '2' },
              { id: 'generate', label: 'Generate', shortLabel: '4' },
              { id: 'settings', label: 'Settings', shortLabel: '5' },
              { id: 'trash', label: '🗑️ Trash', shortLabel: '6' },
            ].map(tab => (
              <button
                key={tab.id}
                className={`
                  flex-1 min-w-max sm:flex-1 sm:min-w-0 px-2 sm:px-4 py-2 rounded transition-colors text-xs sm:text-sm
                  ${activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-dark-bg text-gray-300 hover:bg-gray-700'
                  }
                `}
                onClick={() => setActiveTab(tab.id as any)}
                title={tab.label}
              >
                <span className="hidden sm:inline">{tab.label} ({tab.shortLabel})</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <main className="pb-4">
          {activeTab === 'explorer' && <ExplorerTab />}
          {activeTab === 'compare' && <CompareTab />}
          {activeTab === 'results' && <ResultsTab />}
          {activeTab === 'generate' && <GenerateTab />}
          {activeTab === 'settings' && <SettingsTab />}
          {activeTab === 'trash' && <TrashTab />}
        </main>
      </div>
    </div>
  );
}

export default App;