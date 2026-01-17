// src/background/index.ts

// Create context menu on install
chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: 'refcheckr-verify',
        title: 'RefCheckr: Verify Claim',
        contexts: ['selection']
    });
});

// Open side panel on icon click
chrome.action.onClicked.addListener((tab) => {
    if (tab.id) {
        // Just open the side panel, do NOT set isNewRequest
        chrome.sidePanel.open({ tabId: tab.id });
    }
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab) => {
    if (info.menuItemId === 'refcheckr-verify' && info.selectionText) {
        // 1. Save selection to storage and flag as NEW request
        chrome.storage.local.set({
            selectedClaim: info.selectionText,
            isNewRequest: true, // This tells the side panel to start a new scan
            verificationStatus: 'scanning'
        });

        // 2. Open Side Panel
        if (tab?.id) {
            chrome.sidePanel.open({ tabId: tab.id });
        }
    }
});

// Fetch auth cookie using chrome.cookies API (can read HttpOnly cookies)
async function fetchAuthCookie(url: string): Promise<{ name: string; value: string } | null> {
    const cookieNames = ['better-auth.session_token', '__Secure-better-auth.session_token'];

    for (const name of cookieNames) {
        try {
            const cookie = await chrome.cookies.get({ url, name });
            if (cookie) {
                console.log('[Background] Auth cookie found:', name);
                return { name: cookie.name, value: cookie.value };
            }
        } catch (e) {
            console.error('[Background] Error getting cookie:', e);
        }
    }
    return null;
}

// Handle messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'PAGE_ORIGIN' && message.origin) {
        chrome.storage.local.set({ pageOrigin: message.origin });
    }

    if (message.type === 'SET_AUTH_TOKEN' && message.token) {
        console.log('[Background] Auth token received from content script');
        chrome.storage.local.set({ authToken: message.token });
    }

    if (message.type === 'IDENTIFY_USER' && message.email) {
        chrome.storage.local.get(['manualSignOut'], async (result) => {
            if (result.manualSignOut) {
                return;
            }
            console.log('[Background] Received user identity:', message.email);

            // Save email to local storage
            chrome.storage.local.set({ userEmail: message.email, manualSignOut: false });

            // Fetch auth cookie using cookies API (works with HttpOnly)
            const origin = sender.tab?.url ? new URL(sender.tab.url).origin : 'https://www.besmartonsocial.com';
            const authToken = await fetchAuthCookie(origin);
            if (authToken) {
                console.log('[Background] Auth token stored');
                chrome.storage.local.set({ authToken });
            } else {
                console.warn('[Background] No auth cookie found');
            }
        });
    }
});
