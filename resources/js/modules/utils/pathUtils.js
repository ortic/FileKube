/**
 * Path Utilities
 * Helper functions for path manipulation
 */

import { ROOT_PATH } from '../../config/constants.js';

/**
 * Normalize a path
 * @param {string} path - Path to normalize
 * @returns {string} Normalized path
 */
export function normalizePath(path) {
    if (!path || path === '') {
        return ROOT_PATH;
    }
    return path;
}

/**
 * Get parent directory path
 * @param {string} path - Current path
 * @returns {string} Parent path
 */
export function getParentPath(path) {
    if (path === ROOT_PATH) {
        return ROOT_PATH;
    }
    const parentPath = path.substring(0, path.lastIndexOf('/')) || ROOT_PATH;
    return parentPath;
}

/**
 * Join path segments
 * @param {...string} segments - Path segments
 * @returns {string} Joined path
 */
export function joinPath(...segments) {
    const filtered = segments.filter(s => s && s !== '');
    if (filtered.length === 0) {
        return ROOT_PATH;
    }
    
    let path = filtered.join('/');
    // Ensure leading slash
    if (!path.startsWith('/')) {
        path = '/' + path;
    }
    // Remove duplicate slashes
    path = path.replace(/\/+/g, '/');
    return path;
}

/**
 * Get filename from path
 * @param {string} path - Full path
 * @returns {string} Filename
 */
export function getFilename(path) {
    const parts = path.split('/').filter(p => p);
    return parts[parts.length - 1] || '';
}

/**
 * Check if path is root
 * @param {string} path - Path to check
 * @returns {boolean} True if root
 */
export function isRootPath(path) {
    return normalizePath(path) === ROOT_PATH;
}
