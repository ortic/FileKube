/**
 * Pod Manager Module
 * Handles Kubernetes pod operations and pod filesystem
 */

import { findKubectlPath, executeKubectlCommand } from './kubectl.js';
import { normalizePath, isRootPath, joinPath } from '../utils/pathUtils.js';
import { renderFileList, showLoading, showError, clearSelection, createPodItem } from '../ui/fileList.js';
import { updateBreadcrumb } from '../ui/breadcrumb.js';
import { appState } from '../../state/appState.js';
import { PANEL_MODES, ENTRY_TYPES } from '../../config/constants.js';
import { showStatus } from '../ui/status.js';
import { debugLog } from '../utils/debugLogger.js';

// Alias for convenience
const log = debugLog;

/**
 * Load pods list
 */
export async function loadPods() {
    const fileList = document.getElementById('rightFileList');
    if (!fileList) {
        await log('[podManager] ERROR: rightFileList element not found!', 'ERROR');
        return;
    }
    
    showLoading('right', 'Loading pods...');
    await log('[podManager] Starting loadPods()...');
    
    try {
        // Find kubectl path
        await log('[podManager] Finding kubectl path...');
        const kubectlPath = await findKubectlPath();
        if (!kubectlPath) {
            await log('[podManager] ✗ kubectl path not found', 'ERROR');
            throw new Error('kubectl or minikube is not installed or not found in PATH');
        }
        await log(`[podManager] ✓ Using kubectl path: ${kubectlPath}`);
        
        // Execute kubectl get pods command with all namespaces
        const command = `get pods --all-namespaces -o json`;
        await log(`[podManager] Executing: kubectl ${command}`);
        const result = await executeKubectlCommand(kubectlPath, command);
        
        // Log result for debugging
        await log(`[podManager] kubectl result: exitCode=${result.exitCode}, stdout length=${result.stdOut?.length || 0}, stderr length=${result.stdErr?.length || 0}`);
        
        if (result.exitCode !== 0) {
            const errorMsg = result.stdErr || result.stdOut || 'Failed to get pods';
            await log(`[podManager] ✗ kubectl command failed with exit code ${result.exitCode}`, 'ERROR');
            await log(`[podManager] Full error message: ${errorMsg}`, 'ERROR');
            if (errorMsg.includes('Unable to connect') || errorMsg.includes('connection refused')) {
                throw new Error('Cannot connect to Kubernetes cluster. Check your kubeconfig.');
            } else if (errorMsg.includes('command not found') || errorMsg.includes('not found')) {
                throw new Error('kubectl is not installed or not found in PATH');
            } else if (errorMsg.includes('no server found for cluster')) {
                await log(`[podManager] Cluster context error detected. This usually means kubectl is trying to use a cluster that doesn't exist.`, 'WARNING');
                await log(`[podManager] Try running: kubectl config get-contexts (to see available contexts)`, 'WARNING');
                await log(`[podManager] Try running: kubectl config use-context <context-name> (to switch context)`, 'WARNING');
                throw new Error(`Cluster connection error: ${errorMsg}`);
            } else {
                throw new Error(errorMsg);
            }
        }
        
        // Validate stdout exists and is not empty
        let stdout = result.stdOut;
        if (!stdout || stdout === 'undefined' || typeof stdout !== 'string' || stdout.trim() === '') {
            if (result.stdErr && result.stdErr.trim() !== '' && result.stdErr !== 'undefined') {
                stdout = result.stdErr;
                console.log('Using stderr as output');
            } else {
                console.error('kubectl output:', { stdout: stdout, stderr: result.stdErr, exitCode: result.exitCode });
                throw new Error('kubectl returned empty or invalid output. Check cluster connection.');
            }
        }
        
        // Try to parse JSON
        let podsData;
        try {
            podsData = JSON.parse(stdout);
        } catch (parseError) {
            console.error('JSON parse error:', parseError);
            console.error('kubectl stdout:', stdout);
            const preview = stdout.length > 200 ? stdout.substring(0, 200) + '...' : stdout;
            throw new Error(`Failed to parse kubectl output: ${parseError.message}. Output preview: ${preview}`);
        }
        
        const pods = podsData.items || [];
        
        fileList.innerHTML = '';
        
        if (pods.length === 0) {
            fileList.innerHTML = '<div class="empty">No pods found</div>';
            return;
        }
        
        // Create pod items
        pods.forEach(pod => {
            const item = createPodItem(pod, async (selectedPod) => {
                // Set selected pod and namespace, switch to filesystem mode
                appState.set('selectedPod', selectedPod.metadata.name);
                appState.set('selectedPodNamespace', selectedPod.metadata.namespace || 'default');
                appState.set('rightPanelMode', PANEL_MODES.FILESYSTEM);
                
                // Update UI
                updateRightPanelUI();
                
                // Load root directory of pod
                await loadPodDirectory('/');
            });
            fileList.appendChild(item);
        });
        
    } catch (err) {
        console.error('Error loading pods:', err);
        let errorMessage = err.message || 'Failed to load pods';
        let helpText = 'Make sure kubectl is installed and configured';
        
        if (errorMessage.includes('not installed') || errorMessage.includes('not found')) {
            helpText = 'Install kubectl (or minikube) and ensure it is in your PATH';
        } else if (errorMessage.includes('connect') || errorMessage.includes('kubeconfig')) {
            helpText = 'Configure kubectl with: kubectl config set-context or set KUBECONFIG environment variable';
        }
        
        showError('right', `${errorMessage}<br><small>${helpText}</small>`);
    }
}

/**
 * Load directory from pod using kubectl
 * @param {string} path - Directory path
 */
export async function loadPodDirectory(path) {
    const fileList = document.getElementById('rightFileList');
    const upButton = document.querySelector('.btn-up[data-panel="right"]');
    
    if (!fileList) return;
    
    showLoading('right', 'Loading...');
    
    try {
        // Normalize path
        const normalizedPath = normalizePath(path);
        
        // Find kubectl path
        const kubectlPath = await findKubectlPath();
        if (!kubectlPath) {
            throw new Error('kubectl or minikube is not installed or not found in PATH');
        }
        
        const selectedPod = appState.get('selectedPod');
        const selectedPodNamespace = appState.get('selectedPodNamespace');
        
        if (!selectedPod) {
            throw new Error('No pod selected');
        }
        
        // Execute kubectl exec to list directory
        const namespaceFlag = selectedPodNamespace ? `-n ${selectedPodNamespace}` : '';
        const escapedPath = normalizedPath.replace(/'/g, "'\\''");
        
        // Try different command approaches in order of preference
        const commandAttempts = [
            { cmd: `sh -c "ls -la '${escapedPath}'"`, name: 'ls -la via sh' },
            { cmd: `ls -la ${normalizedPath}`, name: 'direct ls' },
            { cmd: `sh -c "find '${escapedPath}' -maxdepth 1 -print 2>/dev/null"`, name: 'find via sh' },
            { cmd: `sh -c "for f in '${escapedPath}'/* '${escapedPath}'/.*; do [ -e \"\$f\" ] && echo \"\$f\"; done"`, name: 'shell globbing for loop' },
            { cmd: `sh -c "echo '${escapedPath}'/*"`, name: 'echo glob' }
        ];
        
        let result = null;
        let lastError = null;
        
        for (const attempt of commandAttempts) {
            const command = `exec ${namespaceFlag} ${selectedPod} -- ${attempt.cmd}`.trim();
            console.log(`Trying ${attempt.name}:`, command);
            
            try {
                const attemptResult = await executeKubectlCommand(kubectlPath, command);
                
                if (attemptResult.exitCode === 0 && attemptResult.stdOut && attemptResult.stdOut.trim()) {
                    result = attemptResult;
                    console.log(`Success with ${attempt.name}`);
                    break;
                } else if (attemptResult.exitCode !== 127) {
                    lastError = attemptResult.stdErr || attemptResult.stdOut || 'Unknown error';
                } else {
                    lastError = `Command not found (exit 127)`;
                }
            } catch (e) {
                lastError = e.message;
                continue;
            }
        }
        
        if (!result || result.exitCode !== 0) {
            const errorMsg = result ? (result.stdErr || result.stdOut || 'Failed to list directory') : (lastError || 'All command attempts failed');
            
            if (errorMsg.includes('Unable to connect') || errorMsg.includes('connection refused')) {
                throw new Error('Cannot connect to Kubernetes cluster. Check your kubeconfig.');
            } else if (errorMsg.includes('command not found') && errorMsg.includes('kubectl')) {
                throw new Error('kubectl is not installed or not found in PATH');
            } else if (errorMsg.includes('pod') && errorMsg.includes('not found')) {
                throw new Error(`Pod ${selectedPod} not found or no longer exists`);
            } else {
                throw new Error(`Cannot browse this pod. The container may not have standard Unix utilities (ls, sh, find) available. This is common with minimal/distroless container images. Error: ${errorMsg}`);
            }
        }
        
        // Parse output
        const entries = parsePodDirectoryOutput(result.stdOut.trim());
        
        // Update path display
        updateBreadcrumb('right', normalizedPath, (newPath) => {
            loadPodDirectory(newPath);
        });
        appState.set('rightPath', normalizedPath);
        
        // Enable/disable up button
        if (upButton) {
            upButton.disabled = isRootPath(normalizedPath);
        }
        
        // Clear selection when navigating
        clearSelection('right');
        
        // Render file list
        renderFileList('right', entries, normalizedPath, {
            onDirectoryClick: async (filePath) => {
                appState.set('selectedRightFile', null);
                await loadPodDirectory(filePath);
            },
            onFileClick: async (filePath) => {
                appState.set('selectedRightFile', filePath);
            },
            onDoubleClick: async (filePath) => {
                await loadPodDirectory(filePath);
            }
        });
        
    } catch (err) {
        console.error(`Error loading pod directory ${path}:`, err);
        showError('right', err.message || 'Failed to read directory');
    }
}

/**
 * Parse pod directory output
 * @param {string} output - Command output
 * @returns {Array} Array of file/directory entries
 */
function parsePodDirectoryOutput(output) {
    const entries = [];
    const lines = output.split('\n').filter(line => line.trim() && !line.startsWith('total'));
    let parsedAsLs = false;
    
    // Try to parse as ls -la format first
    for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        // ls -la format: permissions links owner group size date time name
        if (parts.length >= 9) {
            const permissions = parts[0];
            const name = parts.slice(8).join(' ');
            
            // Skip . and .. entries
            if (name === '.' || name === '..') continue;
            
            const isDirectory = permissions.startsWith('d');
            entries.push({
                name: name,
                type: isDirectory ? ENTRY_TYPES.DIRECTORY : ENTRY_TYPES.FILE,
                permissions: permissions
            });
            parsedAsLs = true;
        }
    }
    
    // If not parsed as ls format, try parsing as simple file list
    if (!parsedAsLs) {
        const allItems = [];
        const outputLines = output.split('\n').filter(line => line.trim());
        
        const isNewlineSeparated = outputLines.length > 1 || 
                                  (outputLines.length === 1 && outputLines[0].trim().match(/^\/[^\s]+$/));
        
        if (isNewlineSeparated) {
            for (const line of outputLines) {
                const trimmedLine = line.trim();
                if (trimmedLine && trimmedLine !== '') {
                    allItems.push(trimmedLine);
                }
            }
        } else {
            for (const line of outputLines) {
                const trimmedLine = line.trim();
                if (trimmedLine) {
                    const items = trimmedLine.split(/\s+/).filter(item => item && item.trim() && item !== '');
                    allItems.push(...items);
                }
            }
        }
        
        for (const filePath of allItems) {
            if (!filePath || !filePath.trim()) continue;
            
            let trimmedPath = filePath.trim().replace(/^\/+|\/+$/g, '');
            const pathParts = trimmedPath.split('/').filter(p => p && p !== '.' && p !== '..');
            let name = pathParts[pathParts.length - 1] || trimmedPath;
            name = name.replace(/^\/+|\/+$/g, '');
            
            if (name === '.' || name === '..' || name === '' || !name) continue;
            
            const isLikelyDirectory = !name.includes('.') || 
                                     name.match(/^(bin|boot|dev|etc|home|lib|proc|root|run|sbin|sys|tmp|usr|var)$/);
            
            entries.push({
                name: name,
                type: isLikelyDirectory ? ENTRY_TYPES.DIRECTORY : ENTRY_TYPES.FILE,
                permissions: '?'
            });
        }
    }
    
    // Remove duplicates and sort
    const uniqueEntries = [];
    const seen = new Set();
    for (const entry of entries) {
        if (!seen.has(entry.name)) {
            seen.add(entry.name);
            uniqueEntries.push({
                ...entry,
                name: entry.name.replace(/^\/+/, '').trim()
            });
        }
    }
    
    return uniqueEntries.sort((a, b) => {
        if (a.type === ENTRY_TYPES.DIRECTORY && b.type !== ENTRY_TYPES.DIRECTORY) return -1;
        if (a.type !== ENTRY_TYPES.DIRECTORY && b.type !== ENTRY_TYPES.DIRECTORY) return 1;
        return a.name.localeCompare(b.name);
    });
}

/**
 * Copy file from local filesystem to pod
 * @param {string} localFilePath - Local file path
 * @param {string} podDestinationPath - Destination path in pod
 */
export async function copyToPod(localFilePath, podDestinationPath) {
    const selectedPod = appState.get('selectedPod');
    if (!selectedPod) {
        showStatus('No pod selected', 'error');
        return;
    }
    
    try {
        showStatus('Copying file to pod...', 'info', 0);
        
        const kubectlPath = await findKubectlPath();
        if (!kubectlPath) {
            throw new Error('kubectl or minikube is not installed or not found in PATH');
        }
        
        const selectedPodNamespace = appState.get('selectedPodNamespace');
        const namespacePrefix = selectedPodNamespace ? `${selectedPodNamespace}/` : '';
        
        // Normalize pod destination path
        let podPath = normalizePath(podDestinationPath || '/');
        if (podPath === '/') {
            const fileName = localFilePath.split('/').filter(p => p).pop();
            podPath = `/${fileName}`;
        } else {
            const fileName = localFilePath.split('/').filter(p => p).pop();
            if (!podPath.endsWith('/')) {
                podPath = `${podPath}/${fileName}`;
            } else {
                podPath = `${podPath}${fileName}`;
            }
        }
        
        // Build kubectl cp command
        const command = `cp "${localFilePath}" ${namespacePrefix}${selectedPod}:${podPath}`;
        const result = await executeKubectlCommand(kubectlPath, command);
        
        if (result.exitCode !== 0) {
            const errorMsg = result.stdErr || result.stdOut || 'Failed to copy file';
            throw new Error(errorMsg);
        }
        
        showStatus(`File copied to pod successfully: ${podPath}`, 'success');
        
        // Refresh pod directory
        await loadPodDirectory(podDestinationPath || '/');
        
    } catch (err) {
        console.error('Error copying to pod:', err);
        showStatus(`Error: ${err.message || 'Failed to copy file to pod'}`, 'error');
    }
}

/**
 * Copy file from pod to local filesystem
 * @param {string} podFilePath - File path in pod
 * @param {string} localDestinationPath - Local destination path
 */
export async function copyFromPod(podFilePath, localDestinationPath) {
    const selectedPod = appState.get('selectedPod');
    if (!selectedPod) {
        showStatus('No pod selected', 'error');
        return;
    }
    
    try {
        showStatus('Copying file from pod...', 'info', 0);
        
        const kubectlPath = await findKubectlPath();
        if (!kubectlPath) {
            throw new Error('kubectl or minikube is not installed or not found in PATH');
        }
        
        const selectedPodNamespace = appState.get('selectedPodNamespace');
        const namespacePrefix = selectedPodNamespace ? `${selectedPodNamespace}/` : '';
        
        // Normalize local destination path
        let localPath = normalizePath(localDestinationPath || '/');
        if (localPath === '/') {
            const fileName = podFilePath.split('/').filter(p => p).pop();
            localPath = `/${fileName}`;
        } else {
            const fileName = podFilePath.split('/').filter(p => p).pop();
            if (!localPath.endsWith('/')) {
                localPath = `${localPath}/${fileName}`;
            } else {
                localPath = `${localPath}${fileName}`;
            }
        }
        
        // Build kubectl cp command
        const command = `cp ${namespacePrefix}${selectedPod}:${podFilePath} "${localPath}"`;
        const result = await executeKubectlCommand(kubectlPath, command);
        
        if (result.exitCode !== 0) {
            const errorMsg = result.stdErr || result.stdOut || 'Failed to copy file';
            throw new Error(errorMsg);
        }
        
        showStatus(`File copied from pod successfully: ${localPath}`, 'success');
        
        // Refresh local directory
        const { loadDirectory } = await import('../filesystem/localFilesystem.js');
        await loadDirectory('left', localDestinationPath || '/');
        
    } catch (err) {
        console.error('Error copying from pod:', err);
        showStatus(`Error: ${err.message || 'Failed to copy file from pod'}`, 'error');
    }
}

/**
 * Update right panel UI based on mode
 */
export function updateRightPanelUI() {
    const title = document.getElementById('rightPanelTitle');
    const pathBar = document.getElementById('rightPathBar');
    const connectBtn = document.getElementById('btnConnect');
    const upButton = document.querySelector('.btn-up[data-panel="right"]');
    
    const rightPanelMode = appState.get('rightPanelMode');
    const selectedPod = appState.get('selectedPod');
    const selectedPodNamespace = appState.get('selectedPodNamespace');
    
    if (rightPanelMode === PANEL_MODES.FILESYSTEM && selectedPod) {
        const namespaceDisplay = selectedPodNamespace ? `${selectedPodNamespace}/` : '';
        if (title) title.textContent = `Pod: ${namespaceDisplay}${selectedPod}`;
        if (pathBar) pathBar.style.display = 'block';
        if (connectBtn) connectBtn.style.display = 'flex';
        if (upButton) upButton.style.display = 'flex';
    } else {
        if (title) title.textContent = 'Kubernetes Pods (All Namespaces)';
        if (pathBar) pathBar.style.display = 'none';
        if (connectBtn) connectBtn.style.display = 'none';
        if (upButton) upButton.style.display = 'none';
    }
    
    updateCopyButtons();
}

/**
 * Update copy button visibility based on current state
 */
function updateCopyButtons() {
    const leftCopyBtn = document.querySelector('.btn-copy-right[data-panel="left"]');
    const rightCopyBtn = document.querySelector('.btn-copy-left[data-panel="right"]);
    
    const selectedLeftFile = appState.get('selectedLeftFile');
    const selectedRightFile = appState.get('selectedRightFile');
    const rightPanelMode = appState.get('rightPanelMode');
    const selectedPod = appState.get('selectedPod');
    
    // Show right copy button (upload to pod) only when:
    // - A file is selected in left panel
    // - Right panel is in pod filesystem mode
    if (leftCopyBtn) {
        leftCopyBtn.style.display = (selectedLeftFile && rightPanelMode === PANEL_MODES.FILESYSTEM && selectedPod) ? 'flex' : 'none';
    }
    
    // Show left copy button (download from pod) only when:
    // - A file is selected in right panel (pod filesystem)
    // - Right panel is in pod filesystem mode
    if (rightCopyBtn) {
        rightCopyBtn.style.display = (selectedRightFile && rightPanelMode === PANEL_MODES.FILESYSTEM && selectedPod) ? 'flex' : 'none';
    }
}

/**
 * Initialize pod manager subscriptions
 * Call this after DOM is ready
 */
export function initializePodManager() {
    // Subscribe to state changes to update buttons
    appState.subscribe('selectedLeftFile', updateCopyButtons);
    appState.subscribe('selectedRightFile', updateCopyButtons);
    appState.subscribe('rightPanelMode', updateCopyButtons);
    appState.subscribe('selectedPod', updateCopyButtons);
}
