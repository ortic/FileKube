/**
 * Debug Logger
 * Writes logs and displays them in UI
 */

let logBuffer = [];
const MAX_BUFFER_SIZE = 100;
let statusTimeout = null;

/**
 * Log a message
 * @param {string} message - Message to log
 * @param {string} type - Log type (INFO, WARNING, ERROR)
 */
export async function debugLog(message, type = 'INFO') {
    const timestamp = new Date().toLocaleTimeString();
    const logEntry = `[${timestamp}] [${type}] ${message}`;
    
    // Always log to console (this should show in browser DevTools)
    console.log(logEntry);
    
    // Try Neutralino debug.log (for terminal output)
    try {
        if (Neutralino && Neutralino.debug && Neutralino.debug.log) {
            await Neutralino.debug.log(message, type);
        }
    } catch (e) {
        // Ignore if not available
    }
    
    // Add to buffer
    logBuffer.push(logEntry);
    if (logBuffer.length > MAX_BUFFER_SIZE) {
        logBuffer.shift();
    }
    
    // Status UI display removed - logs only go to terminal/console now
}

/**
 * Get recent logs
 * @returns {Array<string>} Array of log entries
 */
export function getRecentLogs() {
    return [...logBuffer];
}

/**
 * Clear log buffer
 */
export function clearLogs() {
    logBuffer = [];
}
