/**
 * Window Resize Handler
 * Handles custom window resizing
 */

import { appState } from '../../state/appState.js';
import { WINDOW_DEFAULTS } from '../../config/constants.js';

/**
 * Setup resize handles
 */
export function setupResizeHandles() {
    const handles = {
        'top': document.querySelector('.resize-handle-top'),
        'right': document.querySelector('.resize-handle-right'),
        'bottom': document.querySelector('.resize-handle-bottom'),
        'left': document.querySelector('.resize-handle-left'),
        'top-left': document.querySelector('.resize-handle-top-left'),
        'top-right': document.querySelector('.resize-handle-top-right'),
        'bottom-left': document.querySelector('.resize-handle-bottom-left'),
        'bottom-right': document.querySelector('.resize-handle-bottom-right')
    };
    
    // Add mousedown listeners to all handles
    Object.keys(handles).forEach(direction => {
        const handle = handles[direction];
        if (handle) {
            handle.addEventListener('mousedown', (e) => {
                e.preventDefault();
                startResize(direction, e);
            });
        }
    });
    
    // Add global mouse move and mouse up listeners
    document.addEventListener('mousemove', handleResize);
    document.addEventListener('mouseup', stopResize);
}

/**
 * Start resizing
 * @param {string} direction - Resize direction
 * @param {MouseEvent} e - Mouse event
 */
async function startResize(direction, e) {
    if (appState.get('isMaximized')) {
        // Can't resize when maximized
        return;
    }
    
    appState.set('isResizing', true);
    appState.set('resizeDirection', direction);
    appState.set('resizeStartX', e.screenX);
    appState.set('resizeStartY', e.screenY);
    
    try {
        const size = await Neutralino.window.getSize();
        const pos = await Neutralino.window.getPosition();
        
        appState.set('resizeStartWidth', size.width || WINDOW_DEFAULTS.WIDTH);
        appState.set('resizeStartHeight', size.height || WINDOW_DEFAULTS.HEIGHT);
        appState.set('resizeStartPosX', pos.x);
        appState.set('resizeStartPosY', pos.y);
    } catch (err) {
        console.error('Error getting window size/position:', err);
        appState.set('isResizing', false);
    }
}

/**
 * Handle resize
 * @param {MouseEvent} e - Mouse event
 */
async function handleResize(e) {
    if (!appState.get('isResizing') || !appState.get('resizeDirection')) return;
    
    e.preventDefault();
    
    const resizeDirection = appState.get('resizeDirection');
    const resizeStartX = appState.get('resizeStartX');
    const resizeStartY = appState.get('resizeStartY');
    const resizeStartWidth = appState.get('resizeStartWidth');
    const resizeStartHeight = appState.get('resizeStartHeight');
    const resizeStartPosX = appState.get('resizeStartPosX');
    const resizeStartPosY = appState.get('resizeStartPosY');
    
    const deltaX = e.screenX - resizeStartX;
    const deltaY = e.screenY - resizeStartY;
    
    let newWidth = resizeStartWidth;
    let newHeight = resizeStartHeight;
    let newX = resizeStartPosX;
    let newY = resizeStartPosY;
    
    // Calculate new dimensions and position based on resize direction
    if (resizeDirection.includes('right')) {
        newWidth = Math.max(WINDOW_DEFAULTS.MIN_WIDTH, resizeStartWidth + deltaX);
    }
    if (resizeDirection.includes('left')) {
        const widthChange = resizeStartWidth - deltaX;
        if (widthChange >= WINDOW_DEFAULTS.MIN_WIDTH) {
            newWidth = widthChange;
            newX = resizeStartPosX + deltaX;
        }
    }
    if (resizeDirection.includes('bottom')) {
        newHeight = Math.max(WINDOW_DEFAULTS.MIN_HEIGHT, resizeStartHeight + deltaY);
    }
    if (resizeDirection.includes('top')) {
        const heightChange = resizeStartHeight - deltaY;
        if (heightChange >= WINDOW_DEFAULTS.MIN_HEIGHT) {
            newHeight = heightChange;
            newY = resizeStartPosY + deltaY;
        }
    }
    
    try {
        // Update position if needed (for left/top edges)
        if (newX !== resizeStartPosX || newY !== resizeStartPosY) {
            await Neutralino.window.move(newX, newY);
        }
        
        // Update size
        await Neutralino.window.setSize({
            width: newWidth,
            height: newHeight
        });
    } catch (err) {
        console.error('Error resizing window:', err);
    }
}

/**
 * Stop resizing
 */
function stopResize() {
    if (appState.get('isResizing')) {
        appState.set('isResizing', false);
        appState.set('resizeDirection', null);
    }
}

/**
 * Update resize handles visibility based on window state
 */
export function updateResizeHandlesVisibility() {
    const handles = document.querySelectorAll('.resize-handle');
    const isMaximized = appState.get('isMaximized');
    
    handles.forEach(handle => {
        handle.style.display = isMaximized ? 'none' : 'block';
    });
}
