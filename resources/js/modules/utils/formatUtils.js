/**
 * Format Utilities
 * Helper functions for formatting data
 */

import { FILE_SIZE_UNITS, FILE_SIZE_BASE } from '../../config/constants.js';

/**
 * Format file size in human-readable format
 * @param {number} bytes - File size in bytes
 * @returns {string} Formatted file size
 */
export function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    
    const i = Math.floor(Math.log(bytes) / Math.log(FILE_SIZE_BASE));
    const size = Math.round(bytes / Math.pow(FILE_SIZE_BASE, i) * 100) / 100;
    return `${size} ${FILE_SIZE_UNITS[i]}`;
}
