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
      <div className="container mx-auto max-w-7xl px-4">
        {/* Tab Navigation */}
        <div className="bg-dark-surface rounded-lg p-1 mb-4">
          <div className="flex gap-1">
            {[
              { id: 'compare', label: 'Compare (1)' },
              { id: 'explorer', label: 'Explorer (3)' },
              { id: 'results', label: 'Results (2)' },
              { id: 'generate', label: 'Generate (4)' },
              { id: 'settings', label: 'Settings (5)' },
              { id: 'trash', label: '🗑️ Trash (6)' },
            ].map(tab => (
              <button
                key={tab.id}
                className={`
                  flex-1 px-4 py-2 rounded transition-colors text-sm
                  ${activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-dark-bg text-gray-300 hover:bg-gray-700'
                  }
                `}
                onClick={() => setActiveTab(tab.id as any)}
              >
                {tab.label}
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