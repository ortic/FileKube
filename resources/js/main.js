// Initialize Neutralino
Neutralino.init();

// Debug Logger - simple version for main.js
async function debugLog(message, type = 'INFO') {
    const timestamp = new Date().toLocaleTimeString();
    const logEntry = `[${timestamp}] [${type}] ${message}`;
    console.log(logEntry);
    
    // Try Neutralino debug.log (outputs to terminal)
    try {
        if (Neutralino && Neutralino.debug && Neutralino.debug.log) {
            await Neutralino.debug.log(message, type);
        }
    } catch (e) {
        // Ignore
    }
}

// Current paths for each panel
let leftPath = '/';
let rightPath = '/';

// Kubernetes pod state
let selectedPod = null;
let selectedPodNamespace = null;
let selectedContainer = null; // Selected container name for multi-container pods
let rightPanelMode = 'pods'; // 'pods' or 'filesystem'

// Selected files for copy operations (arrays for multi-select)
let selectedLeftFiles = [];
let selectedRightFiles = [];

// Handle window close
Neutralino.events.on("windowClose", () => {
    Neutralino.app.exit();
});

// Initialize file manager when ready
Neutralino.events.on("ready", async () => {
    console.log("Neutralino is ready!");
    await loadDirectory('left', leftPath);
    await loadPods();
    setupCopyButtons();
});

// Load directory contents for a panel
async function loadDirectory(panel, path) {
    // Handle right panel differently if in pod mode
    if (panel === 'right' && rightPanelMode === 'filesystem' && selectedPod) {
        await loadPodDirectory(path);
        return;
    }
    
    const fileList = document.getElementById(`${panel}FileList`);
    const pathText = document.getElementById(`${panel}Path`);
    const upButton = document.querySelector(`.btn-up[data-panel="${panel}"]`);
    
    fileList.innerHTML = '<div class="loading">Loading...</div>';
    
    try {
        // Normalize path
        if (!path || path === '') {
            path = '/';
        }
        
        // Read directory
        const entries = await Neutralino.filesystem.readDirectory(path);
        
        // Update path display with clickable breadcrumb
        updateBreadcrumb(panel, path);
        
        // Store current path
        if (panel === 'left') {
            leftPath = path;
        } else {
            rightPath = path;
        }
        
        // Enable/disable up button based on whether we're at root
        if (upButton) {
            upButton.disabled = path === '/';
        }
        
        // Clear and populate file list
        fileList.innerHTML = '';
        
        if (entries.length === 0) {
            fileList.innerHTML = '<div class="empty">Directory is empty</div>';
            return;
        }
        
        // Sort: directories first, then files
        entries.sort((a, b) => {
            if (a.type === 'DIRECTORY' && b.type !== 'DIRECTORY') return -1;
            if (a.type !== 'DIRECTORY' && b.type === 'DIRECTORY') return 1;
            return a.entry.localeCompare(b.entry);
        });
        
        // Clear selection when loading new directory
        if (panel === 'left') {
            selectedLeftFiles = [];
        } else {
            selectedRightFiles = [];
        }
        updateCopyButtons();
        updateSelectionCount(panel);
        
        // Create file items
        entries.forEach(entry => {
            const item = createFileItem(entry, panel, path);
            fileList.appendChild(item);
        });
        
    } catch (err) {
        console.error(`Error loading directory ${path}:`, err);
        fileList.innerHTML = `<div class="error">Error: ${err.message || 'Failed to read directory'}</div>`;
    }
}

// Create SVG icon for folder
function createFolderIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M10 4H4c-1.11 0-2 .89-2 2v12c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2h-8l-2-2z');
    path.setAttribute('fill', '#FFA726');
    
    svg.appendChild(path);
    return svg;
}

// Create SVG icon for file
function createFileIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z');
    path.setAttribute('fill', '#42A5F5');
    
    svg.appendChild(path);
    return svg;
}

// Helper function to get file path from entry
function getFilePath(entry, currentPath) {
    return currentPath === '/' 
        ? `/${entry.entry || entry.name}` 
        : `${currentPath}/${entry.entry || entry.name}`;
}

// Helper function to handle multi-select for file items
function handleFileSelection(item, filePath, panel, event) {
    const selectedFiles = panel === 'left' ? selectedLeftFiles : selectedRightFiles;
    const isShiftPressed = event.shiftKey;
    const isCtrlPressed = event.ctrlKey || event.metaKey; // Support both Ctrl and Cmd
    
    if (isShiftPressed && selectedFiles.length > 0) {
        // Range selection: select all files between last selected and current
        const fileList = document.getElementById(`${panel}FileList`);
        const allItems = Array.from(fileList.querySelectorAll('.file-item:not(.directory)'));
        const currentIndex = allItems.indexOf(item);
        
        // Find the last selected item's index
        let lastSelectedIndex = -1;
        for (let i = allItems.length - 1; i >= 0; i--) {
            if (allItems[i].classList.contains('selected')) {
                lastSelectedIndex = i;
                break;
            }
        }
        
        if (lastSelectedIndex >= 0) {
            const start = Math.min(lastSelectedIndex, currentIndex);
            const end = Math.max(lastSelectedIndex, currentIndex);
            
            // Clear previous selection
            selectedFiles.length = 0;
            allItems.forEach(el => el.classList.remove('selected'));
            
            // Select range
            for (let i = start; i <= end; i++) {
                const rangeItem = allItems[i];
                if (!rangeItem.classList.contains('directory') && rangeItem.dataset.filePath) {
                    rangeItem.classList.add('selected');
                    const rangeFilePath = rangeItem.dataset.filePath;
                    if (!selectedFiles.includes(rangeFilePath)) {
                        selectedFiles.push(rangeFilePath);
                    }
                }
            }
        } else {
            // No previous selection, just select this one
            item.classList.add('selected');
            selectedFiles.push(filePath);
        }
    } else if (isCtrlPressed) {
        // Toggle individual selection
        if (item.classList.contains('selected')) {
            item.classList.remove('selected');
            const index = selectedFiles.indexOf(filePath);
            if (index > -1) {
                selectedFiles.splice(index, 1);
            }
        } else {
            item.classList.add('selected');
            if (!selectedFiles.includes(filePath)) {
                selectedFiles.push(filePath);
            }
        }
    } else {
        // Single selection: clear all and select this one
        document.querySelectorAll(`#${panel}FileList .file-item`).forEach(el => {
            el.classList.remove('selected');
        });
        selectedFiles.length = 0;
        item.classList.add('selected');
        if (!selectedFiles.includes(filePath)) {
            selectedFiles.push(filePath);
        }
    }
    
    updateCopyButtons();
    updateSelectionCount(panel);
}

// Update selection count display
function updateSelectionCount(panel) {
    const selectedFiles = panel === 'left' ? selectedLeftFiles : selectedRightFiles;
    const count = selectedFiles.length;
    
    // Remove existing count badge if any (from body)
    const existingBadge = document.body.querySelector('.selected-count-badge');
    if (existingBadge) {
        existingBadge.remove();
    }
    
    if (count > 0) {
        const badge = document.createElement('div');
        badge.className = 'selected-count-badge';
        badge.textContent = `${count} file${count !== 1 ? 's' : ''} selected`;
        document.body.appendChild(badge);
    }
}

// Create a file item element
function createFileItem(entry, panel, currentPath) {
    const item = document.createElement('div');
    item.className = `file-item ${entry.type === 'DIRECTORY' ? 'directory' : ''}`;
    
    const icon = document.createElement('span');
    icon.className = `file-icon ${entry.type === 'DIRECTORY' ? 'folder-icon' : 'file-icon'}`;
    
    if (entry.type === 'DIRECTORY') {
        icon.appendChild(createFolderIcon());
    } else {
        icon.appendChild(createFileIcon());
    }
    
    const name = document.createElement('span');
    name.className = 'file-name';
    name.textContent = entry.entry;
    
    const size = document.createElement('span');
    size.className = 'file-size';
    if (entry.type === 'FILE' && entry.size !== undefined) {
        size.textContent = formatFileSize(entry.size);
    }
    
    item.appendChild(icon);
    item.appendChild(name);
    item.appendChild(size);
    
    // Store file path as data attribute for easier access
    const filePath = getFilePath(entry, currentPath);
    item.dataset.filePath = filePath;
    
    // Handle click
    item.addEventListener('click', async (event) => {
        if (entry.type === 'DIRECTORY') {
            // Clear selection when navigating
            if (panel === 'left') {
                selectedLeftFiles = [];
            } else {
                selectedRightFiles = [];
            }
            updateCopyButtons();
            updateSelectionCount(panel);
            
            // Navigate into directory
            const newPath = currentPath === '/' 
                ? `/${entry.entry}` 
                : `${currentPath}/${entry.entry}`;
            await loadDirectory(panel, newPath);
        } else {
            // Handle multi-select
            handleFileSelection(item, filePath, panel, event);
        }
    });
    
    // Handle double click for directories
    if (entry.type === 'DIRECTORY') {
        item.addEventListener('dblclick', async () => {
            const newPath = currentPath === '/' 
                ? `/${entry.entry}` 
                : `${currentPath}/${entry.entry}`;
            await loadDirectory(panel, newPath);
        });
    }
    
    // Restore selection state if this file was previously selected
    const selectedFiles = panel === 'left' ? selectedLeftFiles : selectedRightFiles;
    if (selectedFiles.includes(filePath)) {
        item.classList.add('selected');
    }
    
    return item;
}

// Format file size
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// Update breadcrumb navigation
function updateBreadcrumb(panel, path) {
    const pathText = document.getElementById(`${panel}Path`);
    pathText.innerHTML = '';
    
    if (path === '/') {
        const segment = document.createElement('span');
        segment.className = 'path-segment active';
        segment.textContent = '/';
        pathText.appendChild(segment);
        return;
    }
    
    // Split path into segments
    const segments = path.split('/').filter(s => s !== '');
    
    // Add root segment
    const rootSegment = document.createElement('span');
    rootSegment.className = 'path-segment';
    rootSegment.textContent = '/';
    rootSegment.addEventListener('click', () => loadDirectory(panel, '/'));
    pathText.appendChild(rootSegment);
    
    // Add path segments
    segments.forEach((segmentName, index) => {
        // Add separator between segments (not after root, and not before first segment)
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
            segment.addEventListener('click', () => loadDirectory(panel, segmentPath));
        }
        
        pathText.appendChild(segment);
    });
}

// Go up button handlers
document.querySelectorAll('.btn-up').forEach(btn => {
    btn.addEventListener('click', async () => {
        const panel = btn.getAttribute('data-panel');
        const currentPath = panel === 'left' ? leftPath : rightPath;
        
        if (panel === 'right' && rightPanelMode === 'filesystem' && selectedPod) {
            // Handle pod filesystem navigation
            if (currentPath !== '/') {
                const parentPath = currentPath.substring(0, currentPath.lastIndexOf('/')) || '/';
                await loadPodDirectory(parentPath);
            }
        } else {
            // Handle local filesystem navigation
            if (currentPath !== '/') {
                const parentPath = currentPath.substring(0, currentPath.lastIndexOf('/')) || '/';
                await loadDirectory(panel, parentPath);
            }
        }
    });
});

/**
 * Quote a path for use in shell commands (handles spaces)
 * @param {string} path - Path to quote
 * @returns {string} Quoted path
 */
function quotePath(path) {
    // If path already contains quotes, return as-is
    if (path.startsWith('"') && path.endsWith('"')) {
        return path;
    }
    // If path is a command like "minikube kubectl --", only quote the first part
    if (path.includes(' kubectl')) {
        const parts = path.split(' kubectl');
        const firstPart = parts[0];
        const rest = ' kubectl' + (parts[1] || '');
        // Quote first part if it has spaces
        if (firstPart.includes(' ')) {
            return `"${firstPart}"${rest}`;
        }
        return path;
    }
    // If path contains spaces, wrap in quotes
    if (path.includes(' ')) {
        return `"${path}"`;
    }
    return path;
}

// Find kubectl executable path or minikube alternative
// PRIORITIZES regular kubectl to use active cluster context
async function findKubectlPath() {
    await debugLog('[kubectl] Starting kubectl path detection...');
    
    // FIRST: Try actual kubectl binary (prioritize regular kubectl to use active context)
    const commonPaths = [
        '/usr/local/bin/kubectl',
        '/usr/bin/kubectl',
        '/opt/homebrew/bin/kubectl',
        '/snap/bin/kubectl',
        '/usr/local/go/bin/kubectl',
        '/home/remo/.local/bin/kubectl'
    ];
    
    await debugLog('[kubectl] Trying hardcoded kubectl paths...');
    for (const kubectlPath of commonPaths) {
        try {
            await debugLog(`[kubectl] Testing path: ${kubectlPath}`);
            const quotedPath = quotePath(kubectlPath);
            const result = await Neutralino.os.execCommand(`${quotedPath} version --client 2>&1`);
            if (result.exitCode === 0 || result.stdOut.includes('Client Version')) {
                await debugLog(`[kubectl] ✓ Found kubectl at: ${kubectlPath}`);
                return kubectlPath;
            }
        } catch (e) {
            // Continue to next path
        }
    }
    
    // Try using 'which' (Unix/Linux/Mac) or 'where' (Windows) to find kubectl
    await debugLog('[kubectl] Trying "which kubectl"...');
    try {
        const whichResult = await Neutralino.os.execCommand('which kubectl 2>&1');
        if (whichResult.exitCode === 0 && whichResult.stdOut.trim()) {
            const kubectlPath = whichResult.stdOut.trim();
            await debugLog(`[kubectl] Testing found path: ${kubectlPath}`);
            const quotedPath = quotePath(kubectlPath);
            const testResult = await Neutralino.os.execCommand(`${quotedPath} version --client 2>&1`);
            if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                await debugLog(`[kubectl] ✓ Found kubectl via "which": ${kubectlPath}`);
                return kubectlPath;
            }
        }
    } catch (e) {
        // Ignore
    }
    
    // Try Windows 'where' command
    await debugLog('[kubectl] Trying "where kubectl" (Windows)...');
    try {
        const whereResult = await Neutralino.os.execCommand('where kubectl 2>&1');
        if (whereResult.exitCode === 0 && whereResult.stdOut.trim()) {
            const kubectlPath = whereResult.stdOut.trim().split('\n')[0].trim();
            if (kubectlPath) {
                await debugLog(`[kubectl] Testing found path: ${kubectlPath}`);
                const quotedPath = quotePath(kubectlPath);
                const testResult = await Neutralino.os.execCommand(`${quotedPath} version --client 2>&1`);
                if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                    await debugLog(`[kubectl] ✓ Found kubectl via "where": ${kubectlPath}`);
                    return kubectlPath;
                } else {
                    await debugLog(`[kubectl] Test failed: exitCode=${testResult.exitCode}, stdout=${testResult.stdOut?.substring(0, 100)}`);
                }
            }
        }
    } catch (e) {
        await debugLog(`[kubectl] Error testing "where" result: ${e.message}`);
    }
    
    try {
        const whereisResult = await Neutralino.os.execCommand('whereis kubectl 2>&1');
        if (whereisResult.exitCode === 0 && whereisResult.stdOut.includes('kubectl:')) {
            const paths = whereisResult.stdOut.split(':')[1].trim().split(/\s+/);
            for (const kubectlPath of paths) {
                if (kubectlPath) {
                    try {
                        await debugLog(`[kubectl] Testing path from whereis: ${kubectlPath}`);
                        const quotedPath = quotePath(kubectlPath);
                        const testResult = await Neutralino.os.execCommand(`${quotedPath} version --client 2>&1`);
                        if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                            await debugLog(`[kubectl] ✓ Found kubectl via "whereis": ${kubectlPath}`);
                            return kubectlPath;
                        }
                    } catch (e) {
                        // Continue to next path
                    }
                }
            }
        }
    } catch (e) {
        // Ignore
    }
    
    // FALLBACK: Try minikube (only if regular kubectl not found)
    await debugLog('[kubectl] Regular kubectl not found, trying minikube as fallback...');
    const minikubePaths = [
        'minikube',
        '/usr/local/bin/minikube',
        '/usr/bin/minikube',
        '/opt/homebrew/bin/minikube',
        '/snap/bin/minikube',
        '/home/remo/.local/bin/minikube'
    ];
    
    for (const minikubePath of minikubePaths) {
        try {
            await debugLog(`[kubectl] Testing minikube path: ${minikubePath}`);
            const result = await Neutralino.os.execCommand(`${minikubePath} version 2>&1`);
            if (result.exitCode === 0 || result.stdOut.includes('minikube version') || result.stdOut.includes('version:')) {
                const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
                if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                    const minikubeKubectlPath = `${minikubePath} kubectl --`;
                    await debugLog(`[kubectl] ✓ Found minikube kubectl at: ${minikubeKubectlPath}`);
                    return minikubeKubectlPath;
                }
            }
        } catch (e) {
            // Continue to next path
        }
    }
    
    await debugLog('[kubectl] ✗ kubectl not found', 'ERROR');
    return null;
}

// Load pods list
async function loadPods() {
    const fileList = document.getElementById('rightFileList');
    if (!fileList) {
        await debugLog('[podManager] ERROR: rightFileList element not found!', 'ERROR');
        return;
    }
    
    fileList.innerHTML = '<div class="loading">Loading pods...</div>';
    await debugLog('[podManager] Starting loadPods()...');
    
    try {
        // Find kubectl path
        await debugLog('[podManager] Finding kubectl path...');
        const kubectlPath = await findKubectlPath();
        if (!kubectlPath) {
            await debugLog('[podManager] ✗ kubectl path not found', 'ERROR');
            throw new Error('kubectl or minikube is not installed or not found in PATH');
        }
        await debugLog(`[podManager] ✓ Using kubectl path: ${kubectlPath}`);
        
        // Execute kubectl get pods command with all namespaces
        const command = `get pods --all-namespaces -o json`;
        const quotedKubectlPath = quotePath(kubectlPath);
        const fullCommand = `${quotedKubectlPath} ${command} 2>&1`;
        await debugLog(`[podManager] Executing: ${fullCommand}`);
        const result = await Neutralino.os.execCommand(fullCommand);
        
        await debugLog(`[podManager] Command result: exitCode=${result.exitCode}, stdout length=${result.stdOut?.length || 0}, stderr length=${result.stdErr?.length || 0}`);
        
        if (result.exitCode !== 0) {
            const errorMsg = result.stdErr || result.stdOut || 'Failed to get pods';
            await debugLog(`[podManager] ✗ kubectl command failed: ${errorMsg}`, 'ERROR');
            if (errorMsg.includes('Unable to connect') || errorMsg.includes('connection refused')) {
                throw new Error('Cannot connect to Kubernetes cluster. Check your kubeconfig.');
            } else if (errorMsg.includes('command not found') || errorMsg.includes('not found')) {
                throw new Error('kubectl is not installed or not found in PATH');
            } else if (errorMsg.includes('no server found for cluster')) {
                await debugLog(`[podManager] Cluster context error. Try: kubectl config get-contexts`, 'WARNING');
                throw new Error(`Cluster connection error: ${errorMsg}`);
            } else {
                throw new Error(errorMsg);
            }
        }
        
        // Validate stdout exists and is not empty or the string "undefined"
        // Sometimes output might be in stderr even on success, so check both
        let stdout = result.stdOut;
        if (!stdout || stdout === 'undefined' || typeof stdout !== 'string' || stdout.trim() === '') {
            // Try stderr as fallback (some tools output to stderr even on success)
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
            console.error('kubectl stderr:', result.stdErr);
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
            const item = createPodItem(pod);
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
        
        fileList.innerHTML = `<div class="error">Error: ${errorMessage}<br><small>${helpText}</small></div>`;
    }
}

// Create pod icon
function createPodIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z');
    path.setAttribute('fill', '#9C27B0');
    
    svg.appendChild(path);
    return svg;
}

// Create a pod item element
/**
 * Show container selection dialog for pods with multiple containers
 * @param {Array} allContainers - All containers (including init containers)
 * @param {Array} regularContainers - Regular (non-init) containers
 * @returns {Promise<string|null>} Selected container name or null if cancelled
 */
async function showContainerSelectionDialog(allContainers, regularContainers) {
    return new Promise((resolve) => {
        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 10000;
        `;
        
        // Create dialog
        const dialog = document.createElement('div');
        dialog.style.cssText = `
            background: white;
            border-radius: 8px;
            padding: 24px;
            min-width: 400px;
            max-width: 600px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        `;
        
        const title = document.createElement('h3');
        title.textContent = 'Select Container';
        title.style.cssText = 'margin: 0 0 16px 0; font-size: 18px; font-weight: 600;';
        
        const message = document.createElement('p');
        message.textContent = 'This pod has multiple containers. Please select which container you want to browse:';
        message.style.cssText = 'margin: 0 0 16px 0; color: #666; font-size: 14px;';
        
        const containerList = document.createElement('div');
        containerList.style.cssText = 'margin-bottom: 16px;';
        
        // Show regular containers first, then init containers
        regularContainers.forEach(container => {
            const item = document.createElement('div');
            item.style.cssText = `
                padding: 12px;
                border: 1px solid #ddd;
                border-radius: 4px;
                margin-bottom: 8px;
                cursor: pointer;
                transition: all 0.2s;
            `;
            item.onmouseover = () => {
                item.style.background = '#f0f0f0';
                item.style.borderColor = '#007acc';
            };
            item.onmouseout = () => {
                item.style.background = 'white';
                item.style.borderColor = '#ddd';
            };
            
            const name = document.createElement('div');
            name.textContent = container.name;
            name.style.cssText = 'font-weight: 600; margin-bottom: 4px;';
            
            const image = document.createElement('div');
            image.textContent = `Image: ${container.image || 'N/A'}`;
            image.style.cssText = 'font-size: 12px; color: #666;';
            
            item.appendChild(name);
            item.appendChild(image);
            
            item.addEventListener('click', () => {
                overlay.remove();
                resolve(container.name);
            });
            
            containerList.appendChild(item);
        });
        
        // Show init containers separately if any
        const initContainers = allContainers.filter(c => !regularContainers.find(rc => rc.name === c.name));
        if (initContainers.length > 0) {
            const initLabel = document.createElement('div');
            initLabel.textContent = 'Init Containers:';
            initLabel.style.cssText = 'font-weight: 600; margin-top: 16px; margin-bottom: 8px; color: #999; font-size: 12px;';
            containerList.appendChild(initLabel);
            
            initContainers.forEach(container => {
                const item = document.createElement('div');
                item.style.cssText = `
                    padding: 12px;
                    border: 1px solid #ddd;
                    border-radius: 4px;
                    margin-bottom: 8px;
                    cursor: pointer;
                    transition: all 0.2s;
                    opacity: 0.7;
                `;
                item.onmouseover = () => {
                    item.style.background = '#f0f0f0';
                    item.style.borderColor = '#007acc';
                };
                item.onmouseout = () => {
                    item.style.background = 'white';
                    item.style.borderColor = '#ddd';
                };
                
                const name = document.createElement('div');
                name.textContent = `${container.name} (init)`;
                name.style.cssText = 'font-weight: 600; margin-bottom: 4px;';
                
                const image = document.createElement('div');
                image.textContent = `Image: ${container.image || 'N/A'}`;
                image.style.cssText = 'font-size: 12px; color: #666;';
                
                item.appendChild(name);
                item.appendChild(image);
                
                item.addEventListener('click', () => {
                    overlay.remove();
                    resolve(container.name);
                });
                
                containerList.appendChild(item);
            });
        }
        
        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.style.cssText = `
            padding: 8px 16px;
            background: #f0f0f0;
            border: 1px solid #ddd;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
        `;
        cancelBtn.onmouseover = () => {
            cancelBtn.style.background = '#e0e0e0';
        };
        cancelBtn.onmouseout = () => {
            cancelBtn.style.background = '#f0f0f0';
        };
        cancelBtn.addEventListener('click', () => {
            overlay.remove();
            resolve(null);
        });
        
        // Close on overlay click
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                overlay.remove();
                resolve(null);
            }
        });
        
        dialog.appendChild(title);
        dialog.appendChild(message);
        dialog.appendChild(containerList);
        dialog.appendChild(cancelBtn);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
    });
}

function createPodItem(pod) {
    const item = document.createElement('div');
    item.className = 'pod-item';
    
    const icon = document.createElement('span');
    icon.className = 'pod-icon';
    icon.appendChild(createPodIcon());
    
    const name = document.createElement('span');
    name.className = 'file-name';
    // Show namespace/pod-name format
    const namespace = pod.metadata.namespace || 'default';
    name.textContent = `${namespace}/${pod.metadata.name}`;
    
    const status = document.createElement('span');
    status.className = 'file-size';
    status.textContent = pod.status.phase || 'Unknown';
    status.style.color = pod.status.phase === 'Running' ? '#4CAF50' : '#999';
    
    item.appendChild(icon);
    item.appendChild(name);
    item.appendChild(status);
    
    // Handle click
    item.addEventListener('click', async () => {
        // Remove previous selection
        document.querySelectorAll('#rightFileList .pod-item').forEach(el => {
            el.classList.remove('selected');
        });
        item.classList.add('selected');
        
        // Set selected pod and namespace
        selectedPod = pod.metadata.name;
        selectedPodNamespace = pod.metadata.namespace || 'default';
        
        // Get containers from pod spec
        const containers = pod.spec?.containers || [];
        const initContainers = pod.spec?.initContainers || [];
        const allContainers = [...containers, ...initContainers];
        
        // If multiple containers, show selection dialog
        if (allContainers.length > 1) {
            selectedContainer = await showContainerSelectionDialog(allContainers, containers);
            if (!selectedContainer) {
                // User cancelled, don't switch to filesystem mode
                item.classList.remove('selected');
                return;
            }
        } else if (allContainers.length === 1) {
            // Single container, use it automatically
            selectedContainer = allContainers[0].name;
        } else {
            // No containers found (shouldn't happen, but handle gracefully)
            selectedContainer = null;
        }
        
        rightPanelMode = 'filesystem';
        
        // Update UI
        updateRightPanelUI();
        
        // Load root directory of pod
        await loadPodDirectory('/');
    });
    
    return item;
}

// Load directory from pod using kubectl
async function loadPodDirectory(path) {
    const fileList = document.getElementById('rightFileList');
    const pathText = document.getElementById('rightPath');
    const upButton = document.querySelector('.btn-up[data-panel="right"]');
    
    fileList.innerHTML = '<div class="loading">Loading...</div>';
    
    try {
        // Normalize path
        if (!path || path === '') {
            path = '/';
        }
        
        // Find kubectl path (or minikube alternative)
        const kubectlPath = await findKubectlPath();
        if (!kubectlPath) {
            throw new Error('kubectl or minikube is not installed or not found in PATH');
        }
        
        // Execute kubectl exec to list directory
        // Try multiple approaches for maximum compatibility
        // Include namespace and container to ensure we're accessing the correct pod/container
        const namespaceFlag = selectedPodNamespace ? `-n ${selectedPodNamespace}` : '';
        const containerFlag = selectedContainer ? `-c ${selectedContainer}` : '';
        
        // Escape the path properly for shell
        const escapedPath = path.replace(/'/g, "'\\''");
        
        // Try different command approaches in order of preference
        const commandAttempts = [
            // Method 1: Try ls -la (most detailed, works in most standard containers)
            { cmd: `sh -c "ls -la '${escapedPath}'"`, name: 'ls -la via sh' },
            // Method 2: Try direct ls (some containers have ls but not sh)
            { cmd: `ls -la ${path}`, name: 'direct ls' },
            // Method 3: Try find (works in minimal containers, outputs one per line)
            { cmd: `sh -c "find '${escapedPath}' -maxdepth 1 -print 2>/dev/null"`, name: 'find via sh' },
            // Method 4: Try shell globbing with for loop (outputs one per line - best for parsing)
            { cmd: `sh -c "for f in '${escapedPath}'/* '${escapedPath}'/.*; do [ -e \"\$f\" ] && echo \"\$f\"; done"`, name: 'shell globbing for loop' },
            // Method 5: Simple echo (last resort, outputs space-separated on one line)
            { cmd: `sh -c "echo '${escapedPath}'/*"`, name: 'echo glob' }
        ];
        
        let result = null;
        let lastError = null;
        
        for (const attempt of commandAttempts) {
            const quotedKubectlPath = quotePath(kubectlPath);
            // Build command with proper spacing
            const flags = [namespaceFlag, containerFlag].filter(f => f).join(' ');
            const command = `${quotedKubectlPath} exec ${flags} ${selectedPod} -- ${attempt.cmd}`.trim();
            console.log(`Trying ${attempt.name}:`, command);
            
            try {
                const attemptResult = await Neutralino.os.execCommand(command);
                
                if (attemptResult.exitCode === 0 && attemptResult.stdOut && attemptResult.stdOut.trim()) {
                    result = attemptResult;
                    console.log(`Success with ${attempt.name}`);
                    break;
                } else if (attemptResult.exitCode !== 127) {
                    // Not a "command not found" error, might be a different issue
                    lastError = attemptResult.stdErr || attemptResult.stdOut || 'Unknown error';
                } else {
                    // Command not found, try next method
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
        
        // Parse output - handle different output formats
        const output = result.stdOut.trim();
        const entries = [];
        
        // Try to parse as ls -la format first
        const lines = output.split('\n').filter(line => line.trim() && !line.startsWith('total'));
        let parsedAsLs = false;
        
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
                    type: isDirectory ? 'DIRECTORY' : 'FILE',
                    permissions: permissions
                });
                parsedAsLs = true;
            }
        }
        
        // If not parsed as ls format, try parsing as simple file list (from find or echo)
        if (!parsedAsLs) {
            // Split by both newlines and spaces (shell globbing outputs space-separated on one line)
            const allItems = [];
            
            // Check if output is newline-separated (one item per line) or space-separated (all on one line)
            const lines = output.split('\n').filter(line => line.trim());
            
            // Detect format: if we have multiple lines, or single line that looks like a single path (starts with / and no spaces)
            // vs space-separated (single line with multiple space-separated paths)
            const isNewlineSeparated = lines.length > 1 || 
                                      (lines.length === 1 && lines[0].trim().match(/^\/[^\s]+$/));
            
            console.log('Output format detection:', { 
                totalLines: lines.length, 
                firstLine: lines[0]?.substring(0, 100),
                isNewlineSeparated 
            });
            
            if (isNewlineSeparated) {
                // Newline-separated (from for loop or find): each line is one item, don't split by spaces
                for (const line of lines) {
                    const trimmedLine = line.trim();
                    if (trimmedLine && trimmedLine !== '') {
                        allItems.push(trimmedLine);
                    }
                }
                console.log('Treated as newline-separated, items:', allItems);
            } else {
                // Space-separated (from echo *): split by spaces
                for (const line of lines) {
                    const trimmedLine = line.trim();
                    if (trimmedLine) {
                        // Split by one or more whitespace characters
                        const items = trimmedLine.split(/\s+/).filter(item => item && item.trim() && item !== '');
                        console.log('Treated as space-separated, parsed line:', trimmedLine.substring(0, 100), '-> items:', items);
                        allItems.push(...items);
                    }
                }
            }
            
            console.log('All parsed items before processing:', allItems);
            
            for (const filePath of allItems) {
                if (!filePath || !filePath.trim()) continue;
                
                // Extract just the filename from the path
                let trimmedPath = filePath.trim();
                
                // Remove ALL leading and trailing slashes (handle multiple slashes)
                trimmedPath = trimmedPath.replace(/^\/+|\/+$/g, '');
                
                // Split by slashes and get the last non-empty part
                const pathParts = trimmedPath.split('/').filter(p => p && p !== '.' && p !== '..');
                let name = pathParts[pathParts.length - 1] || trimmedPath;
                
                // Final cleanup: remove any remaining slashes from the name
                name = name.replace(/^\/+|\/+$/g, '');
                
                // Skip . and .. entries and empty names
                if (name === '.' || name === '..' || name === '' || !name) continue;
                
                console.log('Processing item:', filePath, '-> name:', name);
                
                // Try to determine if it's a directory
                // For now, we'll try to detect by attempting to list it when clicked
                // But we can make an educated guess: if it doesn't have an extension and looks like a directory name
                const isLikelyDirectory = !name.includes('.') || 
                                         name.match(/^(bin|boot|dev|etc|home|lib|proc|root|run|sbin|sys|tmp|usr|var)$/);
                
                entries.push({
                    name: name,
                    type: isLikelyDirectory ? 'DIRECTORY' : 'FILE',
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
                uniqueEntries.push(entry);
            }
        }
        
        // Convert entries to the format expected below
        // Final cleanup: ensure all names are clean (no leading slashes)
        const cleanedEntries = uniqueEntries.map(entry => ({
            ...entry,
            name: entry.name.replace(/^\/+/, '').trim()
        }));
        
        const finalEntries = cleanedEntries.sort((a, b) => {
            if (a.type === 'DIRECTORY' && b.type !== 'DIRECTORY') return -1;
            if (a.type !== 'DIRECTORY' && b.type === 'DIRECTORY') return 1;
            return a.name.localeCompare(b.name);
        });
        
        console.log('Final entries after cleanup and sort:', finalEntries);
        
        // Update path display
        updateBreadcrumb('right', path);
        rightPath = path;
        
        // Enable/disable up button
        if (upButton) {
            upButton.disabled = path === '/';
        }
        
        // Clear and populate file list
        fileList.innerHTML = '';
        
        // Clear selection when loading new directory
        selectedRightFiles = [];
        updateCopyButtons();
        updateSelectionCount('right');
        
        if (finalEntries.length === 0) {
            fileList.innerHTML = '<div class="empty">Directory is empty</div>';
            return;
        }
        
        // Create file items
        console.log('Creating file items from finalEntries:', finalEntries);
        finalEntries.forEach((entry, index) => {
            console.log(`Creating item ${index}:`, entry);
            const item = createPodFileItem(entry, path);
            fileList.appendChild(item);
        });
        console.log('Total items created:', finalEntries.length);
        
    } catch (err) {
        console.error(`Error loading pod directory ${path}:`, err);
        fileList.innerHTML = `<div class="error">Error: ${err.message || 'Failed to read directory'}</div>`;
    }
}

// Create a file item for pod filesystem
function createPodFileItem(entry, currentPath) {
    const item = document.createElement('div');
    item.className = `file-item ${entry.type === 'DIRECTORY' ? 'directory' : ''}`;
    
    const icon = document.createElement('span');
    icon.className = `file-icon ${entry.type === 'DIRECTORY' ? 'folder-icon' : 'file-icon'}`;
    
    if (entry.type === 'DIRECTORY') {
        icon.appendChild(createFolderIcon());
    } else {
        icon.appendChild(createFileIcon());
    }
    
    const name = document.createElement('span');
    name.className = 'file-name';
    // Ensure name doesn't have leading slashes
    const cleanName = entry.name.replace(/^\/+/, '');
    name.textContent = cleanName;
    console.log('Setting name textContent to:', cleanName, 'from entry.name:', entry.name);
    
    const size = document.createElement('span');
    size.className = 'file-size';
    size.textContent = entry.permissions || '';
    
    item.appendChild(icon);
    item.appendChild(name);
    item.appendChild(size);
    
    // Store file path as data attribute
    const filePath = getFilePath(entry, currentPath);
    item.dataset.filePath = filePath;
    
    // Handle click
    item.addEventListener('click', async (event) => {
        if (entry.type === 'DIRECTORY') {
            // Clear selection when navigating
            selectedRightFiles = [];
            updateCopyButtons();
            updateSelectionCount('right');
            
            // Navigate into directory
            const newPath = currentPath === '/' 
                ? `/${entry.name}` 
                : `${currentPath}/${entry.name}`;
            await loadPodDirectory(newPath);
        } else {
            // Handle multi-select
            handleFileSelection(item, filePath, 'right', event);
        }
    });
    
    // Handle double click for directories
    if (entry.type === 'DIRECTORY') {
        item.addEventListener('dblclick', async () => {
            const newPath = currentPath === '/' 
                ? `/${entry.name}` 
                : `${currentPath}/${entry.name}`;
            await loadPodDirectory(newPath);
        });
    }
    
    // Restore selection state if this file was previously selected
    if (selectedRightFiles.includes(filePath)) {
        item.classList.add('selected');
    }
    
    return item;
}

// Update right panel UI based on mode
function updateRightPanelUI() {
    const title = document.getElementById('rightPanelTitle');
    const pathBar = document.getElementById('rightPathBar');
    const connectBtn = document.getElementById('btnConnect');
    const upButton = document.querySelector('.btn-up[data-panel="right"]');
    const refreshBtn = document.querySelector('.btn-refresh[data-panel="right"]');
    
    if (rightPanelMode === 'filesystem' && selectedPod) {
        const namespaceDisplay = selectedPodNamespace ? `${selectedPodNamespace}/` : '';
        const containerDisplay = selectedContainer ? ` [${selectedContainer}]` : '';
        title.textContent = `Pod: ${namespaceDisplay}${selectedPod}${containerDisplay}`;
        pathBar.style.display = 'block';
        connectBtn.style.display = 'flex';
        if (upButton) upButton.style.display = 'flex';
    } else {
        title.textContent = 'Kubernetes Pods (All Namespaces)';
        pathBar.style.display = 'none';
        connectBtn.style.display = 'none';
        if (upButton) upButton.style.display = 'none';
    }
    updateCopyButtons();
}

// Update copy button visibility based on current state
function updateCopyButtons() {
    const leftCopyBtn = document.querySelector('.btn-copy-right[data-panel="left"]');
    const rightCopyBtn = document.querySelector('.btn-copy-left[data-panel="right"]');
    
    // Show right copy button (upload to pod) only when:
    // - At least one file is selected in left panel
    // - Right panel is in pod filesystem mode
    if (leftCopyBtn) {
        leftCopyBtn.style.display = (selectedLeftFiles.length > 0 && rightPanelMode === 'filesystem' && selectedPod) ? 'flex' : 'none';
    }
    
    // Show left copy button (download from pod) only when:
    // - At least one file is selected in right panel (pod filesystem)
    // - Right panel is in pod filesystem mode
    if (rightCopyBtn) {
        rightCopyBtn.style.display = (selectedRightFiles.length > 0 && rightPanelMode === 'filesystem' && selectedPod) ? 'flex' : 'none';
    }
}

// Setup copy button event handlers
function setupCopyButtons() {
    const leftCopyBtn = document.querySelector('.btn-copy-right[data-panel="left"]');
    const rightCopyBtn = document.querySelector('.btn-copy-left[data-panel="right"]');
    
    if (leftCopyBtn) {
        leftCopyBtn.addEventListener('click', async () => {
            if (selectedLeftFiles.length > 0 && selectedPod) {
                await copyToPod(selectedLeftFiles, rightPath);
            }
        });
    }
    
    if (rightCopyBtn) {
        rightCopyBtn.addEventListener('click', async () => {
            if (selectedRightFiles.length > 0 && selectedPod) {
                await copyFromPod(selectedRightFiles, leftPath);
            }
        });
    }
}

// Show status message
function showStatus(message, type = 'info', duration = 3000) {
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

// Show progress dialog for file copying
function showProgressDialog(title, totalFiles) {
    // Remove existing progress dialog if any
    const existing = document.getElementById('copyProgressDialog');
    if (existing) {
        existing.remove();
    }
    
    const dialog = document.createElement('div');
    dialog.id = 'copyProgressDialog';
    dialog.className = 'copy-progress-dialog';
    dialog.innerHTML = `
        <div class="copy-progress-content">
            <h4>${title}</h4>
            <div class="copy-progress-info">
                <span id="copyProgressText">Preparing...</span>
                <span id="copyProgressCount">0 / ${totalFiles}</span>
            </div>
            <div class="copy-progress-bar-container">
                <div class="copy-progress-bar" id="copyProgressBar"></div>
            </div>
            <div class="copy-progress-file-list" id="copyProgressFileList"></div>
        </div>
    `;
    document.body.appendChild(dialog);
    
    return {
        update: (current, total, fileName, status) => {
            const progressText = document.getElementById('copyProgressText');
            const progressCount = document.getElementById('copyProgressCount');
            const progressBar = document.getElementById('copyProgressBar');
            const fileList = document.getElementById('copyProgressFileList');
            
            if (progressText) progressText.textContent = fileName || `Copying file ${current} of ${total}...`;
            if (progressCount) progressCount.textContent = `${current} / ${total}`;
            if (progressBar) {
                const percentage = (current / total) * 100;
                progressBar.style.width = `${percentage}%`;
            }
            
            if (fileList && fileName) {
                const fileItem = document.createElement('div');
                fileItem.className = `copy-progress-file-item ${status || 'pending'}`;
                fileItem.innerHTML = `
                    <span class="copy-progress-file-name">${fileName}</span>
                    <span class="copy-progress-file-status">${status === 'success' ? '✓' : status === 'error' ? '✗' : '...'}</span>
                `;
                fileList.appendChild(fileItem);
                fileList.scrollTop = fileList.scrollHeight;
            }
        },
        close: () => {
            const dialog = document.getElementById('copyProgressDialog');
            if (dialog) {
                dialog.remove();
            }
        }
    };
}

// Copy file(s) from local filesystem to pod
async function copyToPod(localFilePaths, podDestinationPath) {
    if (!selectedPod) {
        showStatus('No pod selected', 'error');
        return;
    }
    
    // Handle both single file (string) and multiple files (array)
    const files = Array.isArray(localFilePaths) ? localFilePaths : [localFilePaths];
    
    if (files.length === 0) {
        showStatus('No files selected', 'error');
        return;
    }
    
    // Find kubectl path
    const kubectlPath = await findKubectlPath();
    if (!kubectlPath) {
        showStatus('kubectl or minikube is not installed or not found in PATH', 'error');
        return;
    }
    
    // Show progress dialog
    const progress = showProgressDialog('Copying files to pod', files.length);
    
    const namespacePrefix = selectedPodNamespace ? `${selectedPodNamespace}/` : '';
    const containerFlag = selectedContainer ? `-c ${selectedContainer}` : '';
    const quotedKubectlPath = quotePath(kubectlPath);
    
    let successCount = 0;
    let errorCount = 0;
    
    try {
        for (let i = 0; i < files.length; i++) {
            const localFilePath = files[i];
            const fileName = localFilePath.split('/').filter(p => p).pop();
            
            progress.update(i, files.length, fileName, 'pending');
            
            try {
                // Normalize pod destination path
                let podPath = podDestinationPath || '/';
                if (podPath === '/') {
                    podPath = `/${fileName}`;
                } else {
                    if (!podPath.endsWith('/')) {
                        podPath = `${podPath}/${fileName}`;
                    } else {
                        podPath = `${podPath}${fileName}`;
                    }
                }
                
                // Build kubectl cp command
                const flags = containerFlag ? containerFlag : '';
                const command = flags 
                    ? `${quotedKubectlPath} cp ${flags} "${localFilePath}" ${namespacePrefix}${selectedPod}:${podPath}`.trim()
                    : `${quotedKubectlPath} cp "${localFilePath}" ${namespacePrefix}${selectedPod}:${podPath}`.trim();
                
                console.log('Copying to pod:', command);
                const result = await Neutralino.os.execCommand(command);
                
                if (result.exitCode !== 0) {
                    const errorMsg = result.stdErr || result.stdOut || 'Failed to copy file';
                    throw new Error(errorMsg);
                }
                
                successCount++;
                progress.update(i + 1, files.length, fileName, 'success');
            } catch (err) {
                errorCount++;
                console.error(`Error copying ${fileName} to pod:`, err);
                progress.update(i + 1, files.length, fileName, 'error');
            }
        }
        
        // Close progress dialog after a short delay
        setTimeout(() => {
            progress.close();
            
            if (errorCount === 0) {
                showStatus(`Successfully copied ${successCount} file(s) to pod`, 'success');
            } else if (successCount > 0) {
                showStatus(`Copied ${successCount} file(s), ${errorCount} failed`, 'error');
            } else {
                showStatus(`Failed to copy ${errorCount} file(s)`, 'error');
            }
        }, 1000);
        
        // Refresh pod directory to show new files
        await loadPodDirectory(podDestinationPath || '/');
        
    } catch (err) {
        progress.close();
        console.error('Error in copy operation:', err);
        showStatus(`Error: ${err.message || 'Failed to copy files to pod'}`, 'error');
    }
}

// Copy file(s) from pod to local filesystem
async function copyFromPod(podFilePaths, localDestinationPath) {
    if (!selectedPod) {
        showStatus('No pod selected', 'error');
        return;
    }
    
    // Handle both single file (string) and multiple files (array)
    const files = Array.isArray(podFilePaths) ? podFilePaths : [podFilePaths];
    
    if (files.length === 0) {
        showStatus('No files selected', 'error');
        return;
    }
    
    // Find kubectl path
    const kubectlPath = await findKubectlPath();
    if (!kubectlPath) {
        showStatus('kubectl or minikube is not installed or not found in PATH', 'error');
        return;
    }
    
    // Show progress dialog
    const progress = showProgressDialog('Copying files from pod', files.length);
    
    const namespacePrefix = selectedPodNamespace ? `${selectedPodNamespace}/` : '';
    const containerFlag = selectedContainer ? `-c ${selectedContainer}` : '';
    const quotedKubectlPath = quotePath(kubectlPath);
    
    let successCount = 0;
    let errorCount = 0;
    
    try {
        for (let i = 0; i < files.length; i++) {
            const podFilePath = files[i];
            const fileName = podFilePath.split('/').filter(p => p).pop();
            
            progress.update(i, files.length, fileName, 'pending');
            
            try {
                // Normalize local destination path
                let localPath = localDestinationPath || '/';
                if (localPath === '/') {
                    localPath = `/${fileName}`;
                } else {
                    if (!localPath.endsWith('/')) {
                        localPath = `${localPath}/${fileName}`;
                    } else {
                        localPath = `${localPath}${fileName}`;
                    }
                }
                
                // Build kubectl cp command
                const flags = containerFlag ? containerFlag : '';
                const command = flags
                    ? `${quotedKubectlPath} cp ${flags} ${namespacePrefix}${selectedPod}:${podFilePath} "${localPath}"`.trim()
                    : `${quotedKubectlPath} cp ${namespacePrefix}${selectedPod}:${podFilePath} "${localPath}"`.trim();
                
                console.log('Copying from pod:', command);
                const result = await Neutralino.os.execCommand(command);
                
                if (result.exitCode !== 0) {
                    const errorMsg = result.stdErr || result.stdOut || 'Failed to copy file';
                    throw new Error(errorMsg);
                }
                
                successCount++;
                progress.update(i + 1, files.length, fileName, 'success');
            } catch (err) {
                errorCount++;
                console.error(`Error copying ${fileName} from pod:`, err);
                progress.update(i + 1, files.length, fileName, 'error');
            }
        }
        
        // Close progress dialog after a short delay
        setTimeout(() => {
            progress.close();
            
            if (errorCount === 0) {
                showStatus(`Successfully copied ${successCount} file(s) from pod`, 'success');
            } else if (successCount > 0) {
                showStatus(`Copied ${successCount} file(s), ${errorCount} failed`, 'error');
            } else {
                showStatus(`Failed to copy ${errorCount} file(s)`, 'error');
            }
        }, 1000);
        
        // Refresh local directory to show new files
        await loadDirectory('left', localDestinationPath || '/');
        
    } catch (err) {
        progress.close();
        console.error('Error in copy operation:', err);
        showStatus(`Error: ${err.message || 'Failed to copy files from pod'}`, 'error');
    }
}

// Refresh button handlers
document.querySelectorAll('.btn-refresh').forEach(btn => {
    btn.addEventListener('click', async () => {
        const panel = btn.getAttribute('data-panel');
        
        if (panel === 'right') {
            if (rightPanelMode === 'pods') {
                await loadPods();
            } else if (rightPanelMode === 'filesystem' && selectedPod) {
                await loadPodDirectory(rightPath);
            }
        } else {
            const currentPath = panel === 'left' ? leftPath : rightPath;
            await loadDirectory(panel, currentPath);
        }
    });
});

// Connect button handler (disconnect and go back to pods)
document.getElementById('btnConnect').addEventListener('click', async () => {
    selectedPod = null;
    selectedPodNamespace = null;
    selectedContainer = null;
    rightPanelMode = 'pods';
    rightPath = '/';
    selectedRightFile = null;
    updateRightPanelUI();
    await loadPods();
});

// Add navigation: go up one level
document.addEventListener('keydown', async (e) => {
    if (e.key === 'Backspace' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        // Determine which panel is active (could be improved with focus tracking)
        const leftSelected = document.querySelector('#leftFileList .file-item.selected');
        const rightSelected = document.querySelector('#rightFileList .file-item.selected');
        
        if (leftSelected || (!leftSelected && !rightSelected)) {
            // Navigate left panel up
            if (leftPath !== '/') {
                const parentPath = leftPath.substring(0, leftPath.lastIndexOf('/')) || '/';
                await loadDirectory('left', parentPath);
            }
        } else if (rightSelected) {
            // Navigate right panel up
            if (rightPanelMode === 'filesystem' && selectedPod) {
                if (rightPath !== '/') {
                    const parentPath = rightPath.substring(0, rightPath.lastIndexOf('/')) || '/';
                    await loadPodDirectory(parentPath);
                }
            } else {
                if (rightPath !== '/') {
                    const parentPath = rightPath.substring(0, rightPath.lastIndexOf('/')) || '/';
                    await loadDirectory('right', parentPath);
                }
            }
        }
    }
});

