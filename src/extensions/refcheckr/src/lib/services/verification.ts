// Verification Service for RefCheckr

// AI verification backend - localhost:3000 for dev, will be on besmartonsocial.com in prod
export const BACKEND_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Auth/entitlement - always live besmartonsocial.com
export const AUTH_URL = 'https://www.besmartonsocial.com';

export interface VerificationResult {
    status: 'verified' | 'disputed' | 'unverified';
    confidence: number;
    context: string;
    sources?: string[];
    redirectUrl?: string;
}

export interface EntitlementResult {
    authorized: boolean;
    redirectUrl?: string;
    user?: {
        id: string;
        email: string;
    };
}

/**
 * Fetches the auth token from chrome.storage.local
 * This token is set when the user logs in via besmartonsocial.com
 */
export async function getAuthToken(): Promise<{ name: string; value: string } | null> {
    return new Promise((resolve) => {
        if (typeof chrome === 'undefined' || !chrome.storage) {
            console.warn('[RefCheckr] Chrome storage not available');
            resolve(null);
            return;
        }
        chrome.storage.local.get('authToken', (data) => {
            if (chrome.runtime.lastError) {
                console.error('[RefCheckr] Error getting auth token:', chrome.runtime.lastError);
                resolve(null);
            } else {
                const token = data.authToken as { name: string; value: string } | undefined;
                resolve(token || null);
            }
        });
    });
}

/**
 * Sets the auth token in chrome.storage.local
 */
export async function setAuthToken(token: { name: string; value: string }): Promise<void> {
    return new Promise((resolve) => {
        if (typeof chrome === 'undefined' || !chrome.storage) {
            console.warn('[RefCheckr] Chrome storage not available');
            resolve();
            return;
        }
        chrome.storage.local.set({ authToken: token }, () => {
            if (chrome.runtime.lastError) {
                console.error('[RefCheckr] Error setting auth token:', chrome.runtime.lastError);
            }
            resolve();
        });
    });
}

/**
 * Creates headers with auth token for API requests
 */
async function getAuthHeaders(): Promise<HeadersInit> {
    const token = await getAuthToken();
    const headers: HeadersInit = {
        'Content-Type': 'application/json',
    };
    if (token) {
        headers['Authorization'] = `Bearer ${JSON.stringify(token)}`;
    }
    return headers;
}

/**
 * Sends a claim text to the backend for verification.
 * @param text The text of the claim to verify.
 * @returns A promise that resolves to the verification result.
 */
export async function verifyClaim(text: string): Promise<VerificationResult> {
    console.log('[RefCheckr] Verifying claim:', text);
    console.log(`[Service] Fetching from: ${BACKEND_URL}/api/refcheckr/verify-claim`);
    console.log('[Service] Payload:', text);

    try {
        const headers = await getAuthHeaders();
        const response = await fetch(`${BACKEND_URL}/api/refcheckr/verify-claim`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ text }),
        });

        if (response.status === 401) {
            const errorData = await response.json();
            return {
                status: 'unverified',
                confidence: 0,
                context: errorData.error || 'Please sign in to use RefCheckr.',
                redirectUrl: errorData.redirectUrl,
            };
        }

        if (!response.ok) {
            let errorDetail = "";
            try {
                const errorData = await response.json();
                errorDetail = errorData.details || errorData.error || "";
            } catch (e) { }
            throw new Error(errorDetail || `Backend responded with status: ${response.status}`);
        }

        const data = await response.json();
        console.log('[RefCheckr] Backend response data:', data);

        // Normalize response
        const normalized: VerificationResult = {
            status: data.status || (data.verdict === 'false' ? 'disputed' : data.verdict === 'true' ? 'verified' : 'unverified'),
            confidence: data.confidence || 0,
            context: data.context || data.explanation || 'No details provided.',
            sources: data.sources || [],
        };

        console.log('[RefCheckr] Normalized result:', normalized);
        return normalized;
    } catch (error: any) {
        console.error('[RefCheckr] Verification failed:', error);

        // Fallback/Error state
        return {
            status: 'unverified',
            confidence: 0,
            context: error.message || 'Connection error. Please ensure the backend is running.',
        };
    }
}

/**
 * Checks if the user has entitlement to use the extension.
 * Uses the auth token from chrome.storage.local.
 * @returns A promise that resolves to the entitlement result.
 */
export async function checkEntitlement(): Promise<EntitlementResult> {
    console.log('[RefCheckr] Checking entitlement...');

    // Check if user has a valid Better Auth token from besmartonsocial.com
    const token = await getAuthToken();

    if (token) {
        console.log('[RefCheckr] User is authenticated');
        return {
            authorized: true,
        };
    }

    console.log('[RefCheckr] No auth token found');
    return {
        authorized: false,
        redirectUrl: 'https://www.besmartonsocial.com/auth/signin?redirectTo=/app/tools'
    };
}
