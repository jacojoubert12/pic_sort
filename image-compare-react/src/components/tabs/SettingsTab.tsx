import React, { useState, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { api } from '@/services/api';

export const SettingsTab: React.FC = () => {
  const { settings, updateSettings } = useStore();
  const [sourcePath, setSourcePath] = useState('/media/ai/Lexar/Other/Gen/incoming/output');
  const [exportPath, setExportPath] = useState('/media/ai/Lexar/Other/Gen/best/sorted_results');
  const [recentDirs, setRecentDirs] = useState<string[]>([]);
  const [scoresInfo, setScoresInfo] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const response = await api.get('/settings');
      if (response.data) {
        setSourcePath(response.data.sourcePath || sourcePath);
        setExportPath(response.data.exportPath || exportPath);
        updateSettings({
          sourcePath: response.data.sourcePath || sourcePath,
          exportPath: response.data.exportPath || exportPath,
        });
        
        // Load recent directories from settings
        if (response.data.recentDirs) {
          setRecentDirs(response.data.recentDirs);
        }
        
        // Update scores info
        updateScoresInfo(response.data.sourcePath || sourcePath);
      }
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const updateScoresInfo = (path: string) => {
    const safePath = path.replace(/[^a-zA-Z0-9]/g, '_');
    const scoresFile = `scores_${safePath}.json`;
    setScoresInfo(`Using scores file: ${scoresFile}`);
  };

  const updateSourcePath = async () => {
    setIsUpdating(true);
    try {
      await api.post('/settings', {
        sourcePath,
        exportPath,
      });
      
      updateSettings({ sourcePath, exportPath });
      updateScoresInfo(sourcePath);
      
      // Reload settings to get updated recent directories
      await loadSettings();
      
      alert('Settings updated successfully');
    } catch (error) {
      console.error('Error updating settings:', error);
      alert('Failed to update settings');
    } finally {
      setIsUpdating(false);
    }
  };

  const updateExportPath = async () => {
    setIsUpdating(true);
    try {
      await api.post('/settings', {
        sourcePath,
        exportPath,
      });
      
      updateSettings({ sourcePath, exportPath });
      alert('Export path updated successfully');
    } catch (error) {
      console.error('Error updating export path:', error);
      alert('Failed to update export path');
    } finally {
      setIsUpdating(false);
    }
  };

  const selectRecentDir = (dir: string) => {
    if (dir) {
      setSourcePath(dir);
      updateScoresInfo(dir);
    }
  };

  const resetScores = async () => {
    if (window.confirm('Are you sure you want to reset all scores? This cannot be undone.')) {
      try {
        // Reset scores by posting empty object
        await api.post('/scores', {});
        alert('All scores have been reset');
        window.location.reload();
      } catch (error) {
        console.error('Error resetting scores:', error);
        alert('Failed to reset scores');
      }
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h2 className="text-2xl font-bold mb-6">Settings</h2>
      
      <div className="space-y-6">
        {/* Source Directory */}
        <div className="bg-dark-surface p-6 rounded-lg">
          <label className="block text-sm font-medium mb-2">Source Directory:</label>
          <div className="flex gap-2">
            <input
              type="text"
              className="flex-1 px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
              value={sourcePath}
              onChange={(e) => {
                setSourcePath(e.target.value);
                updateScoresInfo(e.target.value);
              }}
              disabled={isUpdating}
            />
            <button
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded disabled:opacity-50"
              onClick={updateSourcePath}
              disabled={isUpdating}
            >
              Update
            </button>
          </div>
          
          {/* Recent Directories */}
          {recentDirs.length > 0 && (
            <div className="mt-4">
              <label className="block text-xs text-gray-400 mb-1">Recent directories:</label>
              <select
                className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                onChange={(e) => selectRecentDir(e.target.value)}
                value=""
              >
                <option value="">-- Select recent directory --</option>
                {recentDirs.map((dir, idx) => (
                  <option key={idx} value={dir}>
                    {dir}
                  </option>
                ))}
              </select>
            </div>
          )}
          
          {/* Scores Info */}
          <div className="mt-2 text-xs text-gray-500">
            {scoresInfo}
          </div>
        </div>
        
        {/* Export Directory */}
        <div className="bg-dark-surface p-6 rounded-lg">
          <label className="block text-sm font-medium mb-2">Export Directory:</label>
          <div className="flex gap-2">
            <input
              type="text"
              className="flex-1 px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
              value={exportPath}
              onChange={(e) => setExportPath(e.target.value)}
              disabled={isUpdating}
            />
            <button
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded disabled:opacity-50"
              onClick={updateExportPath}
              disabled={isUpdating}
            >
              Update
            </button>
          </div>
        </div>
        
        {/* Reset Scores */}
        <div className="bg-dark-surface p-6 rounded-lg">
          <button
            className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded"
            onClick={resetScores}
          >
            Reset All Scores
          </button>
          <p className="mt-2 text-sm text-gray-400">
            This will clear all image scores and marks. This action cannot be undone.
          </p>
        </div>
      </div>
    </div>
  );
};