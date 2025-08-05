import { CompareTab } from '@/components/tabs/CompareTab';
import { ResultsTab } from '@/components/tabs/ResultsTab';
import { ExplorerTab } from '@/components/tabs/ExplorerTab';
import { GenerateTab } from '@/components/tabs/GenerateTab';
import { SettingsTab } from '@/components/tabs/SettingsTab';
import { useStore } from '@/store/useStore';
import { useHotkeys } from 'react-hotkeys-hook';

function App() {
  console.log('App component rendering...');
  try {
    console.log('Getting store state...');
    const { activeTab, setActiveTab } = useStore();
    console.log('Current active tab:', activeTab);
  
  // Keyboard shortcuts
  useHotkeys('1', () => setActiveTab('compare'));
  useHotkeys('2', () => setActiveTab('results'));
  useHotkeys('3', () => setActiveTab('explorer'));
  useHotkeys('4', () => setActiveTab('generate'));
  useHotkeys('5', () => setActiveTab('settings'));
  
  return (
    <div className="min-h-screen bg-dark-bg text-white">
      <div className="container mx-auto max-w-7xl">
        {/* Tab Navigation */}
        <div className="bg-dark-surface rounded-lg p-1 mb-4">
          <div className="flex gap-1">
            {[
              { id: 'compare', label: 'Compare' },
              { id: 'results', label: 'Results' },
              { id: 'explorer', label: 'Explorer' },
              { id: 'generate', label: 'Generate' },
              { id: 'settings', label: 'Settings' },
            ].map(tab => (
              <button
                key={tab.id}
                className={`
                  flex-1 px-4 py-2 rounded transition-colors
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
        
        <main className="p-4">
          {activeTab === 'compare' && <CompareTab />}
          {activeTab === 'results' && <ResultsTab />}
          {activeTab === 'explorer' && <ExplorerTab />}
          {activeTab === 'generate' && <GenerateTab />}
          {activeTab === 'settings' && <SettingsTab />}
        </main>
      </div>
    </div>
  );
  } catch (error) {
    console.error('App error:', error);
    return <div style={{ color: 'white', padding: '20px' }}>Error loading app: {String(error)}</div>;
  }
}

export default App;