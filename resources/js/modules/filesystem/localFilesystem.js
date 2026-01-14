/**
 * Local Filesystem Module
 * Handles local filesystem operations
 */

import { normalizePath, isRootPath } from '../utils/pathUtils.js';
import { renderFileList, showLoading, showError, clearSelection } from '../ui/fileList.js';
import { updateBreadcrumb } from '../ui/breadcrumb.js';
import { appState } from '../../state/appState.js';
import { PANELS } from '../../config/constants.js';

/**
 * Load directory contents for a panel
 * @param {string} panel - Panel identifier ('left' or 'right')
 * @param {string} path - Directory path
 */
export async function loadDirectory(panel, path) {
    const fileList = document.getElementById(`${panel}FileList`);
    const upButton = document.querySelector(`.btn-up[data-panel="${panel}"]`);
    
    if (!fileList) return;
    
    showLoading(panel, 'Loading...');
    
    try {
        // Normalize path
        const normalizedPath = normalizePath(path);
        
        // Read directory
        const entries = await Neutralino.filesystem.readDirectory(normalizedPath);
        
        // Update path display with clickable breadcrumb
        updateBreadcrumb(panel, normalizedPath, (newPath) => {
            loadDirectory(panel, newPath);
        });
        
        // Store current path
        if (panel === PANELS.LEFT) {
            appState.set('leftPath', normalizedPath);
        } else {
            appState.set('rightPath', normalizedPath);
        }
        
        // Enable/disable up button based on whether we're at root
        if (upButton) {
            upButton.disabled = isRootPath(normalizedPath);
        }
        
        // Clear selection when navigating
        clearSelection(panel);
        
        // Render file list
        renderFileList(panel, entries, normalizedPath, {
            onDirectoryClick: async (filePath) => {
                if (panel === PANELS.LEFT) {
                    appState.set('selectedLeftFile', null);
                } else {
                    appState.set('selectedRightFile', null);
                }
                await loadDirectory(panel, filePath);
            },
            onFileClick: async (filePath) => {
                if (panel === PANELS.LEFT) {
                    appState.set('selectedLeftFile', filePath);
                } else {
                    appState.set('selectedRightFile', filePath);
                }
            },
            onDoubleClick: async (filePath) => {
                await loadDirectory(panel, filePath);
            }
        });
        
    } catch (err) {
        console.error(`Error loading directory ${path}:`, err);
        showError(panel, err.message || 'Failed to read directory');
    }
}
