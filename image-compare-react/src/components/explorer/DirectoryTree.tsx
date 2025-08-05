import React, { useState, useEffect } from 'react';
import { imageApi } from '@/services/api';
import { useStore } from '@/store/useStore';
import { ChevronRight, ChevronDown, Folder, FolderOpen } from 'lucide-react';

interface DirectoryNode {
  path: string;
  name: string;
  children?: DirectoryNode[];
  imageCount?: number;
}

interface InternalDirectoryNode {
  path: string;
  name: string;
  children?: Record<string, InternalDirectoryNode>;
  imageCount?: number;
}

interface DirectoryTreeProps {
  selectedDir: string | null;
  onSelectDir: (dir: string) => void;
}

export const DirectoryTree: React.FC<DirectoryTreeProps> = ({ selectedDir, onSelectDir }) => {
  const { settings } = useStore();
  const [directories, setDirectories] = useState<DirectoryNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  
  // Load directory structure
  useEffect(() => {
    loadDirectories();
  }, [settings.sourcePath]);
  
  const loadDirectories = async () => {
    setLoading(true);
    try {
      // Use the simple-directory-tree endpoint
      const data = await imageApi.getDirectoryTree(settings.sourcePath);
      
      if (data.error) {
        console.error('Error loading directories:', data.error);
        setDirectories([]);
        return;
      }
      
      if (data.directories && Array.isArray(data.directories)) {
        // Build tree directly from the directory data
        const sourcePath = settings.sourcePath;
        const rootNode: DirectoryNode = {
          name: sourcePath.split('/').pop() || 'Root',
          path: sourcePath,
          children: data.directories.map((dir: any) => ({
            name: dir.name,
            path: dir.path,
            children: undefined // Mark as not loaded yet
          }))
        };
        
        setDirectories([rootNode]);
      } else {
        console.error('No directory data received', data);
        setDirectories([]);
      }
    } catch (error) {
      console.error('Failed to load directories:', error);
      setDirectories([]);
    } finally {
      setLoading(false);
    }
  };
  
  // Load subdirectories for a specific path
  const loadSubdirectories = async (node: DirectoryNode) => {
    try {
      const data = await imageApi.getDirectoryTree(node.path);
      
      if (data.directories && Array.isArray(data.directories)) {
        // Update node's children
        node.children = data.directories.map((dir: any) => ({
          name: dir.name,
          path: dir.path,
          children: undefined // Mark as not loaded yet
        }));
        
        // Trigger re-render
        setDirectories([...directories]);
      }
    } catch (error) {
      console.error('Failed to load subdirectories:', error);
    }
  };
  
  const buildTree = (paths: string[], basePath: string): DirectoryNode[] => {
    const root: Record<string, InternalDirectoryNode> = {};
    
    paths.forEach(path => {
      // Get relative path from basePath
      const relativePath = path === basePath ? '' : path.substring(basePath.length + 1);
      if (!relativePath && path !== basePath) return;
      
      if (path === basePath) {
        // Add root node
        const parts = basePath.split('/').filter(part => part);
        const rootName = parts[parts.length - 1] || 'Root';
        root[rootName] = {
          path: basePath,
          name: rootName,
          children: {},
        };
      } else {
        // Add child nodes
        const parts = relativePath.split('/').filter(part => part);
        const rootParts = basePath.split('/').filter(part => part);
        const rootName = rootParts[rootParts.length - 1] || 'Root';
        
        if (!root[rootName]) {
          root[rootName] = {
            path: basePath,
            name: rootName,
            children: {},
          };
        }
        
        let current = root[rootName].children as Record<string, InternalDirectoryNode>;
        let currentPath = basePath;
        
        parts.forEach((part, index) => {
          currentPath = `${currentPath}/${part}`;
          
          if (!current[part]) {
            current[part] = {
              path: currentPath,
              name: part,
              children: index < parts.length - 1 ? {} : undefined,
            };
          }
          
          if (index < parts.length - 1) {
            current = current[part].children as Record<string, InternalDirectoryNode>;
          }
        });
      }
    });
    
    const convertToArray = (obj: Record<string, InternalDirectoryNode>): DirectoryNode[] => {
      return Object.values(obj).map(node => ({
        ...node,
        children: node.children ? convertToArray(node.children) : undefined,
      })).sort((a, b) => a.name.localeCompare(b.name));
    };
    
    return convertToArray(root);
  };
  
  const toggleExpanded = (path: string) => {
    const newExpanded = new Set(expanded);
    if (newExpanded.has(path)) {
      newExpanded.delete(path);
    } else {
      newExpanded.add(path);
    }
    setExpanded(newExpanded);
  };
  
  const renderNode = (node: DirectoryNode, depth: number = 0) => {
    const isExpanded = expanded.has(node.path);
    const isSelected = selectedDir === node.path;
    const hasChildren = node.children !== undefined && node.children.length > 0;
    const canHaveChildren = node.children === undefined; // Not loaded yet
    
    return (
      <div key={node.path}>
        <div
          className={`
            flex items-center gap-1 px-2 py-1 cursor-pointer hover:bg-gray-700 rounded
            ${isSelected ? 'bg-blue-600/30 text-blue-300' : ''}
          `}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
          onClick={() => {
            if (hasChildren || canHaveChildren) {
              toggleExpanded(node.path);
              // Load subdirectories if not loaded yet
              if (canHaveChildren && !isExpanded) {
                loadSubdirectories(node);
              }
            }
            onSelectDir(node.path);
          }}
        >
          {(hasChildren || canHaveChildren) && (
            <button
              className="p-0.5 hover:bg-gray-600 rounded"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpanded(node.path);
                // Load subdirectories if not loaded yet
                if (canHaveChildren && !isExpanded) {
                  loadSubdirectories(node);
                }
              }}
            >
              {isExpanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          )}
          {!hasChildren && !canHaveChildren && <div className="w-5" />}
          
          {isExpanded ? (
            <FolderOpen className="w-4 h-4 text-yellow-500" />
          ) : (
            <Folder className="w-4 h-4 text-yellow-600" />
          )}
          
          <span className="flex-1 text-sm">{node.name}</span>
          
          {node.imageCount !== undefined && (
            <span className="text-xs text-gray-500">({node.imageCount})</span>
          )}
        </div>
        
        {isExpanded && hasChildren && (
          <div>
            {node.children!.map(child => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };
  
  if (loading) {
    return <div className="p-4 text-center text-gray-500">Loading directories...</div>;
  }
  
  return (
    <div className="overflow-y-auto max-h-96">
      {directories.length === 0 ? (
        <div className="p-4 text-center text-gray-500">No directories found</div>
      ) : (
        directories.map(dir => renderNode(dir))
      )}
    </div>
  );
};