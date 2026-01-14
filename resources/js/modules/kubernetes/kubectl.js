/**
 * Kubectl Module
 * Handles kubectl path finding and command execution
 */

import { KUBECTL_PATHS } from '../../config/constants.js';

/**
 * Find kubectl executable path or minikube alternative
 * @returns {Promise<string|null>} Path to kubectl or null if not found
 */
export async function findKubectlPath() {
    // First, try minikube (since kubectl might be an alias to minikube kubectl)
    for (const minikubePath of KUBECTL_PATHS.MINIKUBE) {
        try {
            const result = await Neutralino.os.execCommand(`${minikubePath} version 2>&1`);
            if (result.exitCode === 0 || result.stdOut.includes('minikube version') || result.stdOut.includes('version:')) {
                // Test if minikube kubectl works
                const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
                if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                    return `${minikubePath} kubectl --`;
                }
            }
        } catch (e) {
            // Continue to next path
        }
    }
    
    // Try using 'which' or 'whereis' to find minikube
    try {
        const whichResult = await Neutralino.os.execCommand('which minikube 2>&1');
        if (whichResult.exitCode === 0 && whichResult.stdOut.trim()) {
            const minikubePath = whichResult.stdOut.trim();
            const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
            if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                return `${minikubePath} kubectl --`;
            }
        }
    } catch (e) {
        // Ignore
    }
    
    try {
        const whereisResult = await Neutralino.os.execCommand('whereis minikube 2>&1');
        if (whereisResult.exitCode === 0 && whereisResult.stdOut.includes('minikube:')) {
            const paths = whereisResult.stdOut.split(':')[1].trim().split(/\s+/);
            for (const minikubePath of paths) {
                if (minikubePath) {
                    try {
                        const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
                        if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                            return `${minikubePath} kubectl --`;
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
    
    // Try actual kubectl binary (not alias)
    for (const kubectlPath of KUBECTL_PATHS.KUBECTL) {
        try {
            const result = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
            if (result.exitCode === 0 || result.stdOut.includes('Client Version')) {
                return kubectlPath;
            }
        } catch (e) {
            // Continue to next path
        }
    }
    
    // Try using 'which' or 'whereis' to find kubectl
    try {
        const whichResult = await Neutralino.os.execCommand('which kubectl 2>&1');
        if (whichResult.exitCode === 0 && whichResult.stdOut.trim()) {
            const kubectlPath = whichResult.stdOut.trim();
            const testResult = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
            if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                return kubectlPath;
            }
        }
    } catch (e) {
        // Ignore
    }
    
    try {
        const whereisResult = await Neutralino.os.execCommand('whereis kubectl 2>&1');
        if (whereisResult.exitCode === 0 && whereisResult.stdOut.includes('kubectl:')) {
            const paths = whereisResult.stdOut.split(':')[1].trim().split(/\s+/);
            for (const kubectlPath of paths) {
                if (kubectlPath) {
                    try {
                        const testResult = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
                        if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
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
    
    return null;
}

/**
 * Execute kubectl command
 * @param {string} kubectlPath - Path to kubectl
 * @param {string} command - Command to execute
 * @returns {Promise<Object>} Command result
 */
export async function executeKubectlCommand(kubectlPath, command) {
    const fullCommand = `${kubectlPath} ${command} 2>&1`;
    return await Neutralino.os.execCommand(fullCommand);
}
