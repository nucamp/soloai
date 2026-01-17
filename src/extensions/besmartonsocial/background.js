/* eslint-disable no-undef */
const originServer = "http://localhost:5173";

chrome.runtime.onMessage.addListener((request) => {
  if (request.action === 'postMessageToken') {
    const token = request.token;

    // Broadcast the token to all active tabs
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach((tab) => {
        if (tab.id !== undefined) {
          chrome.tabs.sendMessage(tab.id, { action: 'storeToken', token: token });
        }
      });
    });
  }
  if (request.action === 'postConfig') {
    const config = request.config;

    // Broadcast the token to all active tabs
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach((tab) => {
        if (tab.id !== undefined) {
          chrome.tabs.sendMessage(tab.id, { action: 'storeConfig', config });
        }
      });
    });
  }
  if (request.action === 'login') {
    // Delete the existing auth token
    chrome.storage.local.remove('authToken');
    chrome.tabs.create({ url: `${originServer}/auth/signin?redirectTo=/auth/extension` });
  }
});