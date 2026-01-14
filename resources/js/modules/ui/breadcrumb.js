/**
 * Breadcrumb Navigation UI
 * Handles breadcrumb path display and navigation
 */

import { ROOT_PATH } from '../../config/constants.js';
import { normalizePath } from '../utils/pathUtils.js';

/**
 * Update breadcrumb navigation for a panel
 * @param {string} panel - Panel identifier ('left' or 'right')
 * @param {string} path - Current path
 * @param {Function} onNavigate - Callback when path segment is clicked
 */
export function updateBreadcrumb(panel, path, onNavigate) {
    const pathText = document.getElementById(`${panel}Path`);
    if (!pathText) return;
    
    pathText.innerHTML = '';
    
    const normalizedPath = normalizePath(path);
    
    if (normalizedPath === ROOT_PATH) {
        const segment = document.createElement('span');
        segment.className = 'path-segment active';
        segment.textContent = ROOT_PATH;
        pathText.appendChild(segment);
        return;
    }
    
    // Split path into segments
    const segments = normalizedPath.split('/').filter(s => s !== '');
    
    // Add root segment
    const rootSegment = document.createElement('span');
    rootSegment.className = 'path-segment';
    rootSegment.textContent = ROOT_PATH;
    rootSegment.addEventListener('click', () => {
        if (onNavigate) onNavigate(ROOT_PATH);
    });
    pathText.appendChild(rootSegment);
    
    // Add path segments
    segments.forEach((segmentName, index) => {
        // Add separator between segments
        if (index > 0) {
            const separator = document.createElement('span');
            separator.className = 'path-separator';
            separator.textContent = '/';
            pathText.appendChild(separator);
        }
        
        // Build path up to this segment
        const segmentPath = '/' + segments.slice(0, index + 1).join('/');
        
        // Create segment
        const segment = document.createElement('span');
        segment.className = index === segments.length - 1 ? 'path-segment active' : 'path-segment';
        segment.textContent = segmentName;
        
        // Make clickable if not the last (active) segment
        if (index < segments.length - 1) {
            segment.addEventListener('click', () => {
                if (onNavigate) onNavigate(segmentPath);
            });
        }
        
        pathText.appendChild(segment);
    });
}
