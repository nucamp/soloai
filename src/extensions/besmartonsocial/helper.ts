import type { AiPrompt, AiPromptPersona } from '@prisma/client';
import UIComponent from './SocialMediaAI.svelte';
import { mount } from "svelte";

export const originServer = __ORIGIN_SERVER__;
export const endpoint = "api/aitools/besmartonsocial";

export let uiComponent: any | null = null;
export let authToken: {name: string, value: string};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export let userConfig: any;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function setUserConfig(config: any): void {
  userConfig = config;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getUserConfig(): any {
  return userConfig;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function setAuthToken(token: any): void {
  authToken = token;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getAuthToken(): any {
  return authToken;
}

export function initUserConfig() {
  if (!getAuthToken()) {
    return fetchAuthToken()
      .then((token) => {
        if (token) {
          setAuthToken(token);
          return fetchUserConfig(token);
        } else {
          return fetchUserConfig({name: "", value: ""});
        }
      });
  } else {
    return fetchUserConfig(getAuthToken());
  }
}

export async function fetchAuthToken(): Promise<{name: string, value: string} | null> {
  const token = await new Promise<{name: string, value: string} | null>((resolve, reject) => {
    chrome.storage.local.get('authToken', (data) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        if (!data.authToken) {
          resolve(null);
        }
        resolve(data.authToken as {name: string, value: string});
      }
    });
  });
  return token;
}

async function fetchUserConfig (token: {name: string, value: string}): Promise<{error: string, prompts: AiPrompt[], personas: AiPromptPersona[], credits: {totalCredits: number, remainingCredits: number, percentageRemaining: string}}> {
  const url = `${originServer}/${endpoint}/user/config`;
  let content: {error: string, personas: AiPromptPersona[], prompts: AiPrompt[], credits: {totalCredits: number, remainingCredits: number, percentageRemaining: string}};
  const contentError = {error: 'Error connecting to the service. Please refresh your browser, or try again later.', personas: [], prompts: [], credits: {totalCredits: 0, remainingCredits: 0, percentageRemaining: '0%'}};
  try {
    content = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${JSON.stringify(token)}`
      }
    })
    .then((response) => response.json())
    .catch(() => {
      return Promise.resolve(contentError);
    })
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (error) {
    content = contentError;
  }
  setUserConfig(content);
  return content;
}

export function updateUIComponent(data: {postContent?: string, error?: string, consumption?: {cost: number, inputTokens: number, outputTokens: number}, credits?: {totalCredits: number, remainingCredits: number, percentageRemaining: string}}, targetElement: HTMLElement): void {
  const container = document.getElementById('ui-component-container');
  if (container && uiComponent) {
    updatePosition(container, targetElement);

    // Update the content using Svelte 5's update function
    uiComponent.updateState(data);
  }
}

export function hideUIComponent(): void {
  const container = document.getElementById('ui-component-container');
  if (container) {
    container.style.display = 'none';
  }
}

export function showUIComponent(targetElement: HTMLElement): void {
  const container = document.getElementById('ui-component-container');
  if (container) {
    container.style.display = 'flex';
    updatePosition(container, targetElement);
    const config = getUserConfig();
    if (config.error && uiComponent) {
      initUserConfig().then((config) => {
        uiComponent!.updateState({config, error: config.error});
      })
    }
  } else {
    createUIComponent(targetElement, authToken, userConfig);
  }
}

function getPosition(targetElement: HTMLElement): { left: number; top: number } {
  const rect = targetElement.getBoundingClientRect();
  return {
    left: rect.right + window.scrollX + 10,
    top: rect.top + window.scrollY
  };
}

function updatePosition(container: HTMLElement, targetElement: HTMLElement): void {
  const rect = targetElement.getBoundingClientRect();
  let positionSchema  = "bottom";
  if (window.innerWidth >= 760) {
    // if there is less than 350px on the left side of the target element, display the UI component on the right side
    const maxWidth = window.innerWidth - rect.left - targetElement.clientWidth;
    if (maxWidth <= 350) {
      positionSchema = "bottom";
    } else {
      positionSchema = "right";
    }
  }
  const position = getPosition(targetElement);
  if (positionSchema === "right") {
    container.style.position = "absolute";
    container.style.left = `${position.left}px`;
    container.style.top = `${position.top}px`;
    container.style.bottom = "unset";
    container.style.maxWidth = `${window.innerWidth - rect.left - targetElement.clientWidth - 46}px`;
  } else if (positionSchema === "bottom") {
    container.style.maxHeight = `${window.innerHeight - rect.bottom}px`;
    container.style.bottom = `${window.innerWidth - rect.bottom - 16}px`;
    container.style.top = `${position.top + rect.height + 48}px`;
    container.style.position = "absolute";
    container.style.left = "16px";
    container.style.maxWidth = `${window.innerWidth - 32}px`;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createUIComponent (targetElement: HTMLElement, authToken: {name: string, value: string}, userConfig: any): void {
  if (!uiComponent) {
    let container = document.getElementById('ui-component-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'ui-component-container';
      container.style.position = 'absolute';
      container.style.maxWidth = "350px";
      container.style.minHeight = "150px";
      container.style.maxHeight = "350px";
      container.style.width = "100%";
      container.style.height= "250px";
      document.body.appendChild(container);
    }

    uiComponent = mount(UIComponent, {
          target: container,
          props: {
            consumption: {cost: 0, inputTokens: 0, outputTokens: 0},
            credits: userConfig?.credits ?? {totalCredits: 0, remainingCredits: 0, percentageRemaining: "100%"},
            config: userConfig,
            authToken: authToken ?? "",
            postContent: "",
            personaPrompts: [],
            fetching: false,
          }
        });

    updatePosition(container, targetElement);
  } else {
    if (targetElement) updateUIComponent({}, targetElement);
    else hideUIComponent();
  }
}