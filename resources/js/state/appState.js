/**
 * Application State Management
 * Centralized state management for the application
 */

import { PANEL_MODES, ROOT_PATH } from '../config/constants.js';

class AppState {
    constructor() {
        // Panel paths
        this.leftPath = ROOT_PATH;
        this.rightPath = ROOT_PATH;
        
        // Kubernetes state
        this.selectedPod = null;
        this.selectedPodNamespace = null;
        this.rightPanelMode = PANEL_MODES.PODS;
        
        // File selection
        this.selectedLeftFile = null;
        this.selectedRightFile = null;
        
        // Window state
        this.isMaximized = false;
        
        // Resize state
        this.isResizing = false;
        this.resizeDirection = null;
        this.resizeStartX = 0;
        this.resizeStartY = 0;
        this.resizeStartWidth = 0;
        this.resizeStartHeight = 0;
        this.resizeStartPosX = 0;
        this.resizeStartPosY = 0;
        
        // Listeners for state changes
        this.listeners = new Map();
    }
    
    /**
     * Subscribe to state changes
     * @param {string} key - State key to watch
     * @param {Function} callback - Callback function
     */
    subscribe(key, callback) {
        if (!this.listeners.has(key)) {
            this.listeners.set(key, []);
        }
        this.listeners.get(key).push(callback);
    }
    
    /**
     * Unsubscribe from state changes
     * @param {string} key - State key
     * @param {Function} callback - Callback function to remove
     */
    unsubscribe(key, callback) {
        if (this.listeners.has(key)) {
            const callbacks = this.listeners.get(key);
            const index = callbacks.indexOf(callback);
            if (index > -1) {
                callbacks.splice(index, 1);
            }
        }
    }
    
    /**
     * Notify listeners of state change
     * @param {string} key - State key that changed
     */
    notify(key) {
        if (this.listeners.has(key)) {
            this.listeners.get(key).forEach(callback => {
                try {
                    callback(this[key]);
                } catch (error) {
                    console.error(`Error in state listener for ${key}:`, error);
                }
            });
        }
    }
    
    /**
     * Set state value and notify listeners
     * @param {string} key - State key
     * @param {*} value - New value
     */
    set(key, value) {
        if (this[key] !== value) {
            this[key] = value;
            this.notify(key);
        }
    }
    
    /**
     * Get state value
     * @param {string} key - State key
     * @returns {*} State value
     */
    get(key) {
        return this[key];
    }
    
    /**
     * Reset state to initial values
     */
    reset() {
        this.leftPath = ROOT_PATH;
        this.rightPath = ROOT_PATH;
        this.selectedPod = null;
        this.selectedPodNamespace = null;
        this.rightPanelMode = PANEL_MODES.PODS;
        this.selectedLeftFile = null;
        this.selectedRightFile = null;
        this.isMaximized = false;
        this.isResizing = false;
        this.resizeDirection = null;
    }
    
    /**
     * Reset pod-related state
     */
    resetPodState() {
        this.selectedPod = null;
        this.selectedPodNamespace = null;
        this.rightPanelMode = PANEL_MODES.PODS;
        this.rightPath = ROOT_PATH;
        this.selectedRightFile = null;
    }
}

// Export singleton instance
export const appState = new AppState();
