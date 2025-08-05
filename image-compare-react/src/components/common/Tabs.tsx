import React from 'react';

interface Tab {
  id: string;
  label: string;
  component: React.ComponentType;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
}

export const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onTabChange }) => {
  const ActiveComponent = tabs.find(tab => tab.id === activeTab)?.component;
  
  return (
    <div className="h-full flex flex-col">
      {/* Tab Headers */}
      <div className="bg-dark-surface rounded-lg p-1 mb-4">
        <div className="flex gap-1">
          {tabs.map(tab => (
            <button
              key={tab.id}
              className={`
                flex-1 px-4 py-2 rounded transition-colors
                ${activeTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-dark-bg text-gray-300 hover:bg-gray-700'
                }
              `}
              onClick={() => onTabChange(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      
      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        {ActiveComponent && <ActiveComponent />}
      </div>
    </div>
  );
};