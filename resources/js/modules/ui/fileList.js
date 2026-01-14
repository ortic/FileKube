/**
 * File List UI
 * Handles file list rendering and interactions
 */

import { ENTRY_TYPES } from '../../config/constants.js';
import { createFolderIcon, createFileIcon, createPodIcon } from './icons.js';
import { formatFileSize } from '../utils/formatUtils.js';
import { joinPath, normalizePath } from '../utils/pathUtils.js';

/**
 * Create a file item element
 * @param {Object} entry - File/directory entry
 * @param {string} panel - Panel identifier
 * @param {string} currentPath - Current directory path
 * @param {Object} callbacks - Callback functions
 * @returns {HTMLElement} File item element
 */
export function createFileItem(entry, panel, currentPath, callbacks = {}) {
    const { onDirectoryClick, onFileClick, onDoubleClick } = callbacks;
    
    const item = document.createElement('div');
    item.className = `file-item ${entry.type === ENTRY_TYPES.DIRECTORY ? 'directory' : ''}`;
    
    // Icon
    const icon = document.createElement('span');
    icon.className = `file-icon ${entry.type === ENTRY_TYPES.DIRECTORY ? 'folder-icon' : 'file-icon'}`;
    
    if (entry.type === ENTRY_TYPES.DIRECTORY) {
        icon.appendChild(createFolderIcon());
    } else {
        icon.appendChild(createFileIcon());
    }
    
    // Name
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = entry.entry || entry.name;
    
    // Size
    const size = document.createElement('span');
    size.className = 'file-size';
    if (entry.type === ENTRY_TYPES.FILE && entry.size !== undefined) {
        size.textContent = formatFileSize(entry.size);
    }
    
    item.appendChild(icon);
    item.appendChild(name);
    item.appendChild(size);
    
    // Handle click
    item.addEventListener('click', async () => {
        const normalizedPath = normalizePath(currentPath);
        const filePath = normalizedPath === '/' 
            ? `/${entry.entry || entry.name}` 
            : `${normalizedPath}/${entry.entry || entry.name}`;
        
        if (entry.type === ENTRY_TYPES.DIRECTORY) {
            // Clear selection when navigating
            if (onDirectoryClick) {
                await onDirectoryClick(filePath);
            }
        } else {
            // Select file
            document.querySelectorAll(`#${panel}FileList .file-item`).forEach(el => {
                el.classList.remove('selected');
            });
            item.classList.add('selected');
            
            if (onFileClick) {
                await onFileClick(filePath);
            }
        }
    });
    
    // Handle double click for directories
    if (entry.type === ENTRY_TYPES.DIRECTORY && onDoubleClick) {
        item.addEventListener('dblclick', async () => {
            const normalizedPath = normalizePath(currentPath);
            const newPath = normalizedPath === '/' 
                ? `/${entry.entry || entry.name}` 
                : `${normalizedPath}/${entry.entry || entry.name}`;
            await onDoubleClick(newPath);
        });
    }
    
    return item;
}

/**
 * Create a pod item element
 * @param {Object} pod - Pod object
 * @param {Function} onClick - Click callback
 * @returns {HTMLElement} Pod item element
 */
export function createPodItem(pod, onClick) {
    const item = document.createElement('div');
    item.className = 'pod-item';
    
    const icon = document.createElement('span');
    icon.className = 'pod-icon';
    icon.appendChild(createPodIcon());
    
    const name = document.createElement('span');
    name.className = 'file-name';
    const namespace = pod.metadata.namespace || 'default';
    name.textContent = `${namespace}/${pod.metadata.name}`;
    
    const status = document.createElement('span');
    status.className = 'file-size';
    status.textContent = pod.status.phase || 'Unknown';
    status.style.color = pod.status.phase === 'Running' ? '#4CAF50' : '#999';
    
    item.appendChild(icon);
    item.appendChild(name);
    item.appendChild(status);
    
    // Handle click
    item.addEventListener('click', async () => {
        // Remove previous selection
        document.querySelectorAll('#rightFileList .pod-item').forEach(el => {
            el.classList.remove('selected');
        });
        item.classList.add('selected');
        
        if (onClick) {
            await onClick(pod);
        }
    });
    
    return item;
}

/**
 * Render file list
 * @param {string} panel - Panel identifier
 * @param {Array} entries - File/directory entries
 * @param {string} currentPath - Current directory path
 * @param {Object} callbacks - Callback functions
 */
export function renderFileList(panel, entries, currentPath, callbacks = {}) {
    const fileList = document.getElementById(`${panel}FileList`);
    if (!fileList) return;
    
    fileList.innerHTML = '';
    
    if (entries.length === 0) {
        fileList.innerHTML = '<div class="empty">Directory is empty</div>';
        return;
    }
    
    // Sort: directories first, then files
    const sortedEntries = [...entries].sort((a, b) => {
        const aIsDir = a.type === ENTRY_TYPES.DIRECTORY;
        const bIsDir = b.type === ENTRY_TYPES.DIRECTORY;
        
        if (aIsDir && !bIsDir) return -1;
        if (!aIsDir && bIsDir) return 1;
        
        const aName = a.entry || a.name || '';
        const bName = b.entry || b.name || '';
        return aName.localeCompare(bName);
    });
    
    // Create file items
    sortedEntries.forEach(entry => {
        const item = createFileItem(entry, panel, currentPath, callbacks);
        fileList.appendChild(item);
    });
}

/**
 * Show loading state
 * @param {string} panel - Panel identifier
 * @param {string} message - Loading message
 */
export function showLoading(panel, message = 'Loading...') {
    const fileList = document.getElementById(`${panel}FileList`);
    if (fileList) {
        fileList.innerHTML = `<div class="loading">${message}</div>`;
    }
}

/**
 * Show error state
 * @param {string} panel - Panel identifier
 * @param {string} message - Error message
 */
export function showError(panel, message) {
    const fileList = document.getElementById(`${panel}FileList`);
    if (fileList) {
        fileList.innerHTML = `<div class="error">Error: ${message || 'Failed to read directory'}</div>`;
    }
}

/**
 * Clear selection in a panel
 * @param {string} panel - Panel identifier
 */
export function clearSelection(panel) {
    const fileList = document.getElementById(`${panel}FileList`);
    if (fileList) {
        fileList.querySelectorAll('.file-item.selected, .pod-item.selected').forEach(el => {
            el.classList.remove('selected');
        });
    }
}
