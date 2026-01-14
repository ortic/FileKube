/**
 * Window Manager
 * Handles window state tracking (for resize handles)
 */

import { appState } from '../../state/appState.js';

/**
 * Setup window state tracking
 */
export async function setupWindowControls() {
    // Check initial window state (needed for resize handles)
    try {
        const isMaximized = await Neutralino.window.isMaximized();
        appState.set('isMaximized', isMaximized);
    } catch (err) {
        console.error('Error checking window state:', err);
    }
    
    // Listen for window state changes (needed for resize handles)
    setupWindowEventListeners();
}

/**
 * Setup window event listeners
 */
function setupWindowEventListeners() {
    Neutralino.events.on("windowMaximize", () => {
        appState.set('isMaximized', true);
    });
    
    Neutralino.events.on("windowUnmaximize", () => {
        appState.set('isMaximized', false);
    });
}
