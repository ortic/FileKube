/**
 * Status Message UI
 * Handles status message display
 */

import { STATUS_TYPES, STATUS_DURATION } from '../../config/constants.js';

/**
 * Show status message
 * @param {string} message - Message to display
 * @param {string} type - Message type (info, success, error)
 * @param {number} duration - Display duration in ms (0 for indefinite)
 */
export function showStatus(message, type = STATUS_TYPES.INFO, duration = STATUS_DURATION.DEFAULT) {
    const statusEl = document.getElementById('statusMessage');
    if (!statusEl) return;
    
    statusEl.textContent = message;
    statusEl.className = `status-message ${type}`;
    statusEl.style.display = 'block';
    
    if (duration > 0) {
        setTimeout(() => {
            statusEl.style.display = 'none';
        }, duration);
    }
}

/**
 * Hide status message
 */
export function hideStatus() {
    const statusEl = document.getElementById('statusMessage');
    if (statusEl) {
        statusEl.style.display = 'none';
    }
}
