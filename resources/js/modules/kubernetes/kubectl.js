/**
 * Kubectl Module
 * Handles kubectl path finding and command execution
 */

import { KUBECTL_PATHS } from '../../config/constants.js';
import { debugLog } from '../utils/debugLogger.js';

// Alias for convenience
const log = debugLog;

/**
 * Find kubectl executable path or minikube alternative
 * Prioritizes regular kubectl to use the active cluster context
 * Falls back to minikube kubectl only if regular kubectl is not found
 * @returns {Promise<string|null>} Path to kubectl or null if not found
 */
export async function findKubectlPath() {
    await log('[kubectl] Starting kubectl path detection...');
    
    // First, try actual kubectl binary (prioritize regular kubectl to use active context)
    await log('[kubectl] Trying hardcoded kubectl paths...');
    for (const kubectlPath of KUBECTL_PATHS.KUBECTL) {
        try {
            await log(`[kubectl] Testing path: ${kubectlPath}`);
            const result = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
            await log(`[kubectl] Test result for ${kubectlPath}: exitCode=${result.exitCode}, stdout=${result.stdOut?.substring(0, 100)}`);
            if (result.exitCode === 0 || result.stdOut.includes('Client Version')) {
                await log(`[kubectl] ✓ Found kubectl at: ${kubectlPath}`);
                return kubectlPath;
            }
        } catch (e) {
            await log(`[kubectl] Error testing ${kubectlPath}: ${e.message}`);
            // Continue to next path
        }
    }
    
    // Try using 'which' (Unix/Linux/Mac) or 'where' (Windows) to find kubectl
    await log('[kubectl] Trying "which kubectl"...');
    try {
        const whichResult = await Neutralino.os.execCommand('which kubectl 2>&1');
        await log(`[kubectl] "which kubectl" result: exitCode=${whichResult.exitCode}, stdout=${whichResult.stdOut?.trim()}`);
        if (whichResult.exitCode === 0 && whichResult.stdOut.trim()) {
            const kubectlPath = whichResult.stdOut.trim();
            await log(`[kubectl] Testing found path: ${kubectlPath}`);
            const testResult = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
            await log(`[kubectl] Test result: exitCode=${testResult.exitCode}, stdout=${testResult.stdOut?.substring(0, 100)}`);
            if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                await log(`[kubectl] ✓ Found kubectl via "which": ${kubectlPath}`);
                return kubectlPath;
            }
        }
    } catch (e) {
        await log(`[kubectl] Error with "which kubectl": ${e.message}`);
        // Ignore
    }
    
    // Try Windows 'where' command
    await log('[kubectl] Trying "where kubectl" (Windows)...');
    try {
        const whereResult = await Neutralino.os.execCommand('where kubectl 2>&1');
        await log(`[kubectl] "where kubectl" result: exitCode=${whereResult.exitCode}, stdout=${whereResult.stdOut?.trim()}`);
        if (whereResult.exitCode === 0 && whereResult.stdOut.trim()) {
            // 'where' may return multiple paths, use the first one
            const kubectlPath = whereResult.stdOut.trim().split('\n')[0].trim();
            await log(`[kubectl] Testing found path: ${kubectlPath}`);
            if (kubectlPath) {
                const testResult = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
                await log(`[kubectl] Test result: exitCode=${testResult.exitCode}, stdout=${testResult.stdOut?.substring(0, 100)}`);
                if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                    await log(`[kubectl] ✓ Found kubectl via "where": ${kubectlPath}`);
                    return kubectlPath;
                }
            }
        }
    } catch (e) {
        await log(`[kubectl] Error with "where kubectl": ${e.message}`);
        // Ignore
    }
    
    await log('[kubectl] Trying "whereis kubectl"...');
    try {
        const whereisResult = await Neutralino.os.execCommand('whereis kubectl 2>&1');
        await log(`[kubectl] "whereis kubectl" result: exitCode=${whereisResult.exitCode}, stdout=${whereisResult.stdOut?.trim()}`);
        if (whereisResult.exitCode === 0 && whereisResult.stdOut.includes('kubectl:')) {
            const paths = whereisResult.stdOut.split(':')[1].trim().split(/\s+/);
            for (const kubectlPath of paths) {
                if (kubectlPath) {
                    try {
                        await log(`[kubectl] Testing path from whereis: ${kubectlPath}`);
                        const testResult = await Neutralino.os.execCommand(`${kubectlPath} version --client 2>&1`);
                        if (testResult.exitCode === 0 || testResult.stdOut.includes('Client Version')) {
                            await log(`[kubectl] ✓ Found kubectl via "whereis": ${kubectlPath}`);
                            return kubectlPath;
                        }
                    } catch (e) {
                        // Continue to next path
                    }
                }
            }
        }
    } catch (e) {
        await log(`[kubectl] Error with "whereis kubectl": ${e.message}`);
        // Ignore
    }
    
    // Fallback: try minikube (since kubectl might be an alias to minikube kubectl)
    // Note: minikube kubectl uses the minikube cluster context, so this is only a fallback
    await log('[kubectl] Regular kubectl not found, trying minikube as fallback...');
    for (const minikubePath of KUBECTL_PATHS.MINIKUBE) {
        try {
            await log(`[kubectl] Testing minikube path: ${minikubePath}`);
            const result = await Neutralino.os.execCommand(`${minikubePath} version 2>&1`);
            if (result.exitCode === 0 || result.stdOut.includes('minikube version') || result.stdOut.includes('version:')) {
                // Test if minikube kubectl works
                const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
                await log(`[kubectl] minikube kubectl test result: exitCode=${kubectlTest.exitCode}`);
                if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                    const minikubeKubectlPath = `${minikubePath} kubectl --`;
                    await log(`[kubectl] ✓ Found minikube kubectl at: ${minikubeKubectlPath}`);
                    return minikubeKubectlPath;
                }
            }
        } catch (e) {
            await log(`[kubectl] Error testing minikube path ${minikubePath}: ${e.message}`);
            // Continue to next path
        }
    }
    
    // Try using 'which' (Unix/Linux/Mac) or 'where' (Windows) to find minikube
    await log('[kubectl] Trying "which minikube"...');
    try {
        const whichResult = await Neutralino.os.execCommand('which minikube 2>&1');
        if (whichResult.exitCode === 0 && whichResult.stdOut.trim()) {
            const minikubePath = whichResult.stdOut.trim();
            await log(`[kubectl] Testing minikube from "which": ${minikubePath}`);
            const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
            if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                const minikubeKubectlPath = `${minikubePath} kubectl --`;
                await log(`[kubectl] ✓ Found minikube kubectl via "which": ${minikubeKubectlPath}`);
                return minikubeKubectlPath;
            }
        }
    } catch (e) {
        await log(`[kubectl] Error with "which minikube": ${e.message}`);
        // Ignore
    }
    
    // Try Windows 'where' command for minikube
    await log('[kubectl] Trying "where minikube" (Windows)...');
    try {
        const whereResult = await Neutralino.os.execCommand('where minikube 2>&1');
        if (whereResult.exitCode === 0 && whereResult.stdOut.trim()) {
            const minikubePath = whereResult.stdOut.trim().split('\n')[0].trim();
            await log(`[kubectl] Testing minikube from "where": ${minikubePath}`);
            if (minikubePath) {
                const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
                if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                    const minikubeKubectlPath = `${minikubePath} kubectl --`;
                    await log(`[kubectl] ✓ Found minikube kubectl via "where": ${minikubeKubectlPath}`);
                    return minikubeKubectlPath;
                }
            }
        }
    } catch (e) {
        await log(`[kubectl] Error with "where minikube": ${e.message}`);
        // Ignore
    }
    
    await log('[kubectl] Trying "whereis minikube"...');
    try {
        const whereisResult = await Neutralino.os.execCommand('whereis minikube 2>&1');
        if (whereisResult.exitCode === 0 && whereisResult.stdOut.includes('minikube:')) {
            const paths = whereisResult.stdOut.split(':')[1].trim().split(/\s+/);
            for (const minikubePath of paths) {
                if (minikubePath) {
                    try {
                        await log(`[kubectl] Testing minikube from "whereis": ${minikubePath}`);
                        const kubectlTest = await Neutralino.os.execCommand(`${minikubePath} kubectl -- version --client 2>&1`);
                        if (kubectlTest.exitCode === 0 || kubectlTest.stdOut.includes('Client Version')) {
                            const minikubeKubectlPath = `${minikubePath} kubectl --`;
                            await log(`[kubectl] ✓ Found minikube kubectl via "whereis": ${minikubeKubectlPath}`);
                            return minikubeKubectlPath;
                        }
                    } catch (e) {
                        // Continue to next path
                    }
                }
            }
        }
    } catch (e) {
        await log(`[kubectl] Error with "whereis minikube": ${e.message}`);
        // Ignore
    }
    
    await log('[kubectl] ✗ kubectl not found', 'WARNING');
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
    await log(`[kubectl] Executing command: ${fullCommand}`);
    const result = await Neutralino.os.execCommand(fullCommand);
    await log(`[kubectl] Command result: exitCode=${result.exitCode}`);
    await log(`[kubectl] stdout (first 500 chars): ${result.stdOut?.substring(0, 500)}`);
    if (result.stdErr) {
        await log(`[kubectl] stderr (first 500 chars): ${result.stdErr?.substring(0, 500)}`, 'WARNING');
    }
    return result;
}
