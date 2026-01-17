import type { AiPrompt } from '@prisma/client';
import { facebook } from './facebook';
import { endpoint, fetchAuthToken, getAuthToken, initUserConfig, originServer, setAuthToken, setUserConfig, showUIComponent, uiComponent, updateUIComponent, hideUIComponent } from './helper';
import { linkedin } from './linkedin';
import { reddit } from './reddit';
import { threads } from './threads';
import { twitter } from './twitter';
import type { GeneratePostEvent } from './types';

let media: reddit | twitter | linkedin | facebook | threads | null = null;

// Initiate the extension UI
if (window.location.href.includes('reddit.com')) {
  media = new reddit();
} else if (window.location.href.includes('twitter.com') || window.location.href.includes('x.com')) {
  media = new twitter();
} else if (window.location.href.includes('linkedin.com')) {
  media = new linkedin();
} else if (window.location.href.includes('facebook.com')) {
  media = new facebook();
} else if (window.location.href.includes('threads.net')) {
  media = new threads();
}

init();

async function init() {
  if (media) {
    const config = await initUserConfig();
    if (config) {
      setUserConfig(config);
    }
  }
};

// Add URL change detection
let lastUrl = window.location.href;

// Create an observer instance to watch for URL changes
const observer = new MutationObserver(() => {
  if (lastUrl !== window.location.href) {
    lastUrl = window.location.href;
    hideUIComponent();
  }
});

// Start observing
observer.observe(document, { subtree: true, childList: true });

// Handle page unload
window.addEventListener('beforeunload', () => {
  hideUIComponent();
  observer.disconnect();
});

// Event listener for the custom event
document.addEventListener('generate-post', ((event: GeneratePostEvent) => {
  const text = event.detail;
  if (media) media.generatePost(text);
}) as EventListener) ;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
document.addEventListener('fetch-data', ((event: any) => {
  const prompts = event.detail.prompts;
  fetchDataAndUpdateUI(prompts);
}) as EventListener) ;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
document.addEventListener('put-prompt', ((event: any) => {
  const prompt = event.detail.prompt;
  putPrompt(prompt);
}) as EventListener) ;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
document.addEventListener('select-persona', ((event: any) => {
  const persona = event.detail.persona;
  getPersonaPrompts(persona);
}) as EventListener) ;

window.addEventListener('resize', () => {
  if (media) {
    const currentElement = media.getCurrentElement();
    if (currentElement) {
      showUIComponent(currentElement);
    }
  }
});

window.addEventListener('message', (event) => {
  if (event.origin === origin && event.data.type === 'SET_AUTH_TOKEN') {
    const token = event.data.token;

    // Send the token to the background script
    chrome.runtime.sendMessage({ action: 'postMessageToken', token: token });
  }
  if (event.origin === origin && event.data.type === 'SET_CONFIG') {
    const config = event.data.config;

    // Send the token to the background script
    chrome.runtime.sendMessage({ action: 'postConfig', config });
  }

});

chrome.runtime.onMessage.addListener(async (message) => {
  if (message.action === 'storeToken') {
    const token = message.token;
    setAuthToken(token);
    const config = await initUserConfig();
    // Store the token in chrome.storage
    chrome.storage.local.set({ authToken: token }, () => {
      console.log("storeToken", config)
      try {
        console.log("storeToken", token.value, config, config.error)
        uiComponent!.updateState({ authToken: token, config: config, error: config.error });
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (error) {
        // console.error('Error setting token in Svelte component:', error);
      }
    });
  }
  if (message.action === 'storeConfig') {
    const config = message.config;
    console.log("storeConfig", config)
    chrome.storage.local.set({ config }, () => {
      try {
        uiComponent!.updateState({ config, error: config.error });
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (error) {
        // console.error('Error setting config in Svelte component:', error);
      }
    });
  }
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchDataAndUpdateUI(prompts: any): Promise<void> {
  if (media) {
    const targetElement = media.getCurrentElement();
    const username = media.getCurrentUsername()
    if (!targetElement) return;
    try {
      if (!getAuthToken()) {
        const token = await fetchAuthToken();
        if (!token) {
          chrome.runtime.sendMessage({ action: 'login' });
          return;
        } else {
          setAuthToken(token);
        }
      }
      uiComponent!.updateState({ fetching: true });
      const posts = media.getPosts();
      const url = `${originServer}/${endpoint}/generate`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${JSON.stringify(getAuthToken())}`
        },
        body: JSON.stringify({posts, location: window.location, username, prompts})
      }).then((response) => response.json());
  
      uiComponent!.updateState({ fetching: false });
      updateUIComponent({error: response.error, postContent: response.content, consumption: response.consumption, credits: response.credits}, targetElement);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      if (uiComponent) {
        updateUIComponent({error: 'Error occurred while fetching data'}, targetElement);
      }
    }
  }
}

async function putPrompt (prompt: AiPrompt) {
  const url = `${originServer}/${endpoint}/prompt`;
  await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${JSON.stringify(getAuthToken())}`
    },
    body: JSON.stringify(prompt)
  })
  .then((response) => response.json() as Promise<{error?: string, prompts: AiPrompt[]}>)
  .then((response) => {
    uiComponent!.updateState({ personaPrompts: response.prompts, error: response.error });
  })
}

async function getPersonaPrompts (persona: string) {
  const url = `${originServer}/${endpoint}/prompt?promptPersona=${persona}`;
  await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${JSON.stringify(getAuthToken())}`
    },
  })
  .then((response) => response.json() as Promise<{error?: string, prompts: AiPrompt[]}>)
  .then((response) => {
    uiComponent!.updateState({ personaPrompts: response.prompts, error: response.error });
  })
}