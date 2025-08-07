#!/bin/bash

# Fix unused variables by prefixing with underscore or removing them

# Fix DirectoryTree.tsx - remove unused buildTree function
sed -i '95,144d' src/components/explorer/DirectoryTree.tsx

# Fix QueueManager.tsx - prefix unused settings with underscore
sed -i "s/const { referenceImage, settings }/const { referenceImage, settings: _settings }/" src/components/generate/QueueManager.tsx

# Fix CompareTab.tsx - remove unused updatedData assignment
sed -i "334s/const updatedData = //" src/components/tabs/CompareTab.tsx

# Fix ExplorerTab.tsx issues
sed -i "s/setReferenceImage,//" src/components/tabs/ExplorerTab.tsx
sed -i "s/const \[allDirectories,/const [_allDirectories,/" src/components/tabs/ExplorerTab.tsx
# Remove unused handleMarkStatus function (lines 181-193)
sed -i '181,193d' src/components/tabs/ExplorerTab.tsx
# Remove unused selectAll function (lines 220-222 after previous deletion)
sed -i '207,209d' src/components/tabs/ExplorerTab.tsx
# Remove onToggleSelection from props
sed -i '/onToggleSelection,/d' src/components/tabs/ExplorerTab.tsx

# Fix ResultsTab.tsx - prefix unused event with underscore
sed -i "s/event: React.MouseEvent/_event: React.MouseEvent/" src/components/tabs/ResultsTab.tsx

# Fix SettingsTab.tsx - remove unused settings
sed -i "s/const { settings, updateSettings }/const { updateSettings }/" src/components/tabs/SettingsTab.tsx

# Fix api.ts - prefix unused parameters with underscore
sed -i "s/trackInteraction: async (path: string, interactionType: string)/trackInteraction: async (_path: string, _interactionType: string)/" src/services/api.ts

echo "TypeScript errors fixed!"