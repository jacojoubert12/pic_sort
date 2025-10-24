import React, { useState, useEffect } from 'react';
import { useStore } from '@/store';
import { settingsApi } from '@/services/api';

export const SettingsTab: React.FC = () => {
  const { settings, setSettings } = useStore();
  const [sourcePath, setSourcePath] = useState(settings.sourcePath);
  const [exportPath, setExportPath] = useState(settings.exportPath);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    setSourcePath(settings.sourcePath);
    setExportPath(settings.exportPath);
  }, [settings]);

  const updateSettings = async () => {
    setIsUpdating(true);
    try {
      const newSettings = {
        sourcePath,
        exportPath,
      };

      await settingsApi.saveSettings(newSettings);
      setSettings({ ...settings, ...newSettings });

      alert('Settings updated successfully');
    } catch (error) {
      console.error('Error updating settings:', error);
      alert('Failed to update settings');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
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
              onChange={(e) => setSourcePath(e.target.value)}
              disabled={isUpdating}
              placeholder="Enter path to image directory..."
            />
            <button
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded disabled:opacity-50"
              onClick={updateSettings}
              disabled={isUpdating}
            >
              Update
            </button>
          </div>
          <div className="mt-2 text-xs text-gray-500">
            This is the directory where the app will look for images to compare.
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
              placeholder="Enter path for exported images..."
            />
            <button
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded disabled:opacity-50"
              onClick={updateSettings}
              disabled={isUpdating}
            >
              Update
            </button>
          </div>
          <div className="mt-2 text-xs text-gray-500">
            This is where selected images will be exported to.
          </div>
        </div>

        {/* Current Configuration */}
        <div className="bg-dark-surface p-6 rounded-lg">
          <h3 className="text-lg font-medium mb-4">Current Configuration</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="font-medium text-gray-300">Source Path:</div>
              <div className="text-gray-400 break-all">{settings.sourcePath}</div>
            </div>
            <div>
              <div className="font-medium text-gray-300">Export Path:</div>
              <div className="text-gray-400 break-all">{settings.exportPath}</div>
            </div>
          </div>
        </div>

        {/* Application Info */}
        <div className="bg-dark-surface p-6 rounded-lg">
          <h3 className="text-lg font-medium mb-4">Application Info</h3>
          <div className="text-sm text-gray-400 space-y-2">
            <div><strong>Version:</strong> 2.0.0</div>
            <div><strong>Description:</strong> AI Image Comparison and Generation System</div>
            <div><strong>Features:</strong></div>
            <ul className="list-disc list-inside ml-4 space-y-1">
              <li>Image comparison and scoring system</li>
              <li>Directory-based image organization</li>
              <li>Infinite scroll pagination</li>
              <li>Keyboard shortcuts for efficiency</li>
              <li>Batch selection and queue management</li>
              <li>Mobile-responsive design</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};