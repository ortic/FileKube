/**
 * Application Constants
 * Centralized configuration and constants
 */

export const PANEL_MODES = {
    PODS: 'pods',
    FILESYSTEM: 'filesystem'
};

export const PANELS = {
    LEFT: 'left',
    RIGHT: 'right'
};

export const ENTRY_TYPES = {
    DIRECTORY: 'DIRECTORY',
    FILE: 'FILE'
};

export const STATUS_TYPES = {
    INFO: 'info',
    SUCCESS: 'success',
    ERROR: 'error'
};

export const WINDOW_DEFAULTS = {
    WIDTH: 1200,
    HEIGHT: 700,
    MIN_WIDTH: 600,
    MIN_HEIGHT: 400
};

export const KUBECTL_PATHS = {
    MINIKUBE: [
        'minikube',
        '/usr/local/bin/minikube',
        '/usr/bin/minikube',
        '/opt/homebrew/bin/minikube',
        '/snap/bin/minikube',
        '/home/remo/.local/bin/minikube'
    ],
    KUBECTL: [
        '/usr/local/bin/kubectl',
        '/usr/bin/kubectl',
        '/opt/homebrew/bin/kubectl',
        '/snap/bin/kubectl',
        '/usr/local/go/bin/kubectl',
        '/home/remo/.local/bin/kubectl'
    ]
};

export const FILE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB'];
export const FILE_SIZE_BASE = 1024;

export const ROOT_PATH = '/';

export const STATUS_DURATION = {
    DEFAULT: 3000,
    INDEFINITE: 0
};
