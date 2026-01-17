<script lang="ts">
	import type { AiPrompt, AiPromptPersona } from "@prisma/client";
	import { hideUIComponent, originServer } from "./helper";
	import CreditCounter from "./CreditCounter.svelte";

  interface Props {
    postContent?: string;
    error?: string;
    config?: {error: string, personas: AiPromptPersona[], prompts: AiPrompt[], credits: {totalCredits: number, remainingCredits: number, percentageRemaining: string}};
    consumption: {cost: number, inputTokens: number, outputTokens: number};
    personaPrompts?: AiPrompt[];
    credits: {totalCredits: number, remainingCredits: number, percentageRemaining: string};
    authToken: {name: string, value: string};
    fetching?: boolean;
  }

  let {
    postContent = $bindable(''),
    error = $bindable(''),
    config = $bindable({ error: "", personas: [], prompts: [], credits: { totalCredits: 0, remainingCredits: 0, percentageRemaining: '0%'}}),
    consumption = $bindable({ cost: 0, inputTokens: 0, outputTokens: 0 }),
    personaPrompts = $bindable([]),
    credits = $bindable({ totalCredits: 0, remainingCredits: 0, percentageRemaining: '0%' }),
    authToken = $bindable({ name: '', value: '' }),
    fetching = $bindable(false)
  }: Props = $props();

  // Export update functions for external state management
  export function updateState(updates: Partial<{
    postContent: string;
    error: string;
    config: typeof config;
    consumption: typeof consumption;
    personaPrompts: AiPrompt[];
    credits: typeof credits;
    authToken: typeof authToken;
    fetching: boolean;
  }>) {
    if (updates.postContent !== undefined) postContent = updates.postContent;
    if (updates.error !== undefined) error = updates.error;
    if (updates.config !== undefined) config = updates.config;
    if (updates.consumption !== undefined) consumption = updates.consumption;
    if (updates.personaPrompts !== undefined) personaPrompts = updates.personaPrompts;
    if (updates.credits !== undefined) credits = updates.credits;
    if (updates.authToken !== undefined) authToken = updates.authToken;
    if (updates.fetching !== undefined) fetching = updates.fetching;
  }
  
  let promptPersona: string = $state('default');
  let editedPrompt: AiPrompt | null = $state(null);
  let hoveredPrompt: AiPrompt | null = $state(null);

  // Helper function to create absolute URL from relative path
  function toAbsoluteUrl(path: string | null | undefined): string {
    if (!path) return '';
    // If already absolute URL, return as-is
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    // Remove leading slash if present and combine with origin
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    return `${originServer}/${cleanPath}`;
  }

  // Get the current persona object
  let currentPersona = $derived(
    config?.personas?.find(p => p.name === promptPersona) ||
    config?.personas?.find(p => p.name === 'default')
  );

  // Get the current persona's absolute image URL
  let currentPersonaImage = $derived(toAbsoluteUrl(currentPersona?.image));

  // Derive the sorted and organized prompts list
  let postPrompts = $derived(
    (() => {
      const source = personaPrompts?.length ? personaPrompts : (config?.prompts ?? []);
      const sorted = [...source].sort((a, b) =>
        a.promptSelected === b.promptSelected ? 0 : a.promptSelected ? -1 : 1
      );

      const system = sorted.find((p) => p.promptName === 'system');
      const user = sorted.find((p) => p.promptName === 'user');
      const others = sorted.filter((p) => p.promptName !== 'system' && p.promptName !== 'user');

      const result: AiPrompt[] = [];
      if (system) result.push(system);
      if (user) result.push(user);
      result.push(...others);
      return result;
    })()
  );

  // Side effect: Auto-select character limit prompt for Twitter/X
  $effect(() => {
    if (config?.prompts && window && (window.location.href.includes('twitter.com') || window.location.href.includes('x.com'))) {
      const firstCharacterPrompt = config.prompts.find((p) => (/\d+c/.test(p.promptName!)));
      if (firstCharacterPrompt) {
        firstCharacterPrompt.promptSelected = true;
      }
    }
  });

  // function that copies the content of the UI component to the clipboard
  function copyToClipboard() {
    navigator.clipboard.writeText(postContent).then(() => {
      document.dispatchEvent(new CustomEvent('generate-post', { detail: postContent }));
    }).catch((error) => {
      console.error('Failed to copy to clipboard', error);
    });
  }

  function editPrompt(prompt: AiPrompt) {
    editedPrompt = prompt;
    // assign focus to the textarea id=promptValue
    setTimeout(() => {
      const promptValue = document.getElementById('promptValue');
      if (promptValue) {
        promptValue.focus();
      }
    }, 0);
  }

  function savePrompt(updatedPrompt: AiPrompt | null) {
    if (updatedPrompt) {
      // Update the prompt in the config (source data)
      config.prompts = config.prompts.map(prompt => {
        if (prompt.id === updatedPrompt.id) {
          prompt.promptValue = updatedPrompt.promptValue;
        }
        return prompt;
      });

      // Also update personaPrompts if it contains this prompt
      if (personaPrompts && personaPrompts.length > 0) {
        personaPrompts = personaPrompts.map(prompt => {
          if (prompt.id === updatedPrompt.id) {
            prompt.promptValue = updatedPrompt.promptValue;
          }
          return prompt;
        });
      }

      callPutPrompt(updatedPrompt);
      editedPrompt = null;
    }
  }

  function selectPrompt(prompt: AiPrompt) {
    // Toggle the prompt selected value by replacing the object to trigger reactivity
    const newSelected = !prompt.promptSelected;

    // Update the prompt in the appropriate source array to trigger reactivity
    if (personaPrompts && personaPrompts.length > 0) {
      personaPrompts = personaPrompts.map(p =>
        p.id === prompt.id ? { ...p, promptSelected: newSelected } : p
      );
    } else if (config?.prompts) {
      config = {
        ...config,
        prompts: config.prompts.map(p =>
          p.id === prompt.id ? { ...p, promptSelected: newSelected } : p
        )
      };
    }
    // The sorting will happen automatically through the derived value
  }

  function defaultPrompt (prompt: AiPrompt | null) {
    // Find the prompt in the config and reset the prompt value to the default value
    if (prompt) {
      const defaultPrompt = config.prompts.find(configPrompt => configPrompt.id === prompt.id);
      if (defaultPrompt) {
        prompt.promptValue = defaultPrompt.promptValue;
        prompt.promptOrder = defaultPrompt.promptOrder;
      }
    }
  }

  function handleLogin() {
    // Send message to the background script to trigger login
    chrome.runtime.sendMessage({ action: 'login' });
  }

  function handleLogout() {
    // Send message to the background script to trigger login
    chrome.runtime.sendMessage({ action: 'logout' });
  }  

  function clearGeneration() {
    postContent = '';
  }

  function generatePost() {
    document.dispatchEvent(new CustomEvent('fetch-data', { detail: { prompts: postPrompts.filter((p) => p.promptSelected) } }));
  }

  function callPutPrompt(prompt: AiPrompt) {
    document.dispatchEvent(new CustomEvent('put-prompt', { detail: { prompt } }));
  }

  function selectPersona(persona: string) {
    promptPersona = persona;
    document.dispatchEvent(new CustomEvent('select-persona', { detail: { persona } }));
  }

  function closeUI() {
    hideUIComponent();
  }

  function handleContainerClick(event: MouseEvent) {
    // If the event element hierarchie includes id "editform" then return
    if ((event.target as HTMLElement).closest('#editform')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  let isDragging: boolean = false;
  let startX: number;
  let scrollLeft: number;

  function startDrag(event: MouseEvent) {
    const target = event.currentTarget as HTMLElement;
    isDragging = true;
    startX = event.pageX - target.offsetLeft;
    scrollLeft = target.scrollLeft;
    target.classList.add('active'); // Optional: Add a class to indicate dragging
  }

  function stopDrag(event: MouseEvent) {
    const target = event.currentTarget as HTMLElement;
    isDragging = false;
    target.classList.remove('active'); // Optional: Remove the active class
  }

  function drag(event: MouseEvent) {
    if (!isDragging) return;

    event.preventDefault(); // Prevent default behavior
    const target = event.currentTarget as HTMLElement;
    const x = event.pageX - target.offsetLeft;
    const walk = (x - startX) * 2; // Scroll speed multiplier
    target.scrollLeft = scrollLeft - walk;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bsos-ui-container" onclick={handleContainerClick} onmousedown={handleContainerClick}>
  <div class="bsos-actions">
    <div class="bsos-col bsos-keep-size" style="width: 40px; align-items: center; justify-content: space-between;">
      <div class="bsos-col">
        <div
          class="bsos-close-div bsos-close-div-opacity"
          style="background-image: url('{currentPersonaImage}');"
          onclick={closeUI}
          title="Close"
        >X</div>
        {#each config.personas as persona}
          {#if promptPersona !== persona.name}
            <div
              class="bsos-close-div bsos-close-div-opacity"
              style="background-image: url('{toAbsoluteUrl(persona.image)}');"
              onclick={() => selectPersona(persona.name)}
              title="Use {persona.description}"
            ></div>
          {/if}
        {/each}
      </div>
      <div style="width: 32px; height: 32px; display: contents;">
        <CreditCounter {credits}/>
      </div>
    </div>
    <div class="bsos-col" style="justify-content: space-start;  width: calc(100% - 20px);">
      <div class="bsos-row bsos-keep-size">
        {#if !authToken || (error && error.includes('Unauthorized') || (config.error && config.error.includes('Unauthorized')))}
          <div class="bsos-action-button" onclick={handleLogin}>Login</div> 
        {:else}
          <div class="bsos-scrollable-wrapper"
            onmousedown={startDrag}
            onmouseleave={stopDrag}
            onmouseup={stopDrag}
            onmousemove={drag}
            >
            {#each postPrompts as prompt }
              <div class="bsos-prompt-button {prompt.promptSelected ? 'selected' : ''}" 
                onclick={() => selectPrompt(prompt)}
                onmouseenter={() => hoveredPrompt = prompt}
                onmouseleave={() => hoveredPrompt = null}
                title="{prompt.promptValue}"
              >
                <div>{prompt.promptSelected ? '✓' : ''} {prompt.promptName}</div>
                <div onclick={(event) => {event.stopPropagation(); editPrompt(prompt)}} class="bsos-gear">
                  <img class="bsos-img" src="https://www.lupinlearn.org/icons/aitools/bsos-gear.svg" alt="Edit">
                </div>
              </div>
            {/each}
          </div>
          <div class="bsos-keep-size">
            {#if !config.error}
              <div class="bsos-action-button" onclick={generatePost}>
                Generate
                <img class="bsos-img" src="https://www.lupinlearn.org/icons/aitools/alltools-dark.svg" alt="Generate">
              </div> 
            {/if}
          </div>
        {/if}
      </div>
      <div class="bsos-col" style="justify-content: space-between; height: 100%;">
        <div class="bsos-content">
          {#if fetching}
            <div class="bsos-spinner-container">
              <div class="bsos-spinner"></div>
            </div>
          {:else}
            {#if postContent && !editedPrompt}
              {@html postContent}
            {:else if !editedPrompt && !config.error}
              <div>Click on the prompt options and generate a post</div>
            {:else if config.error || error}
              <div>{config.error || error}</div>
            {:else if editedPrompt}
              <!-- an input bind to editPost.promptValue -->
              <div id="editform" class="bsos-col edit-form">
                <div class="bsos-promptedit">Prompt:
                  <textarea 
                    rows="5"
                    tabindex="0"
                    id="promptValue"
                    bind:value={editedPrompt.promptValue}
                  ></textarea>
                </div>
                <div>Order: 
                  <input type="number" 
                    tabindex="0"
                    id="promptOrder"
                    bind:value={editedPrompt.promptOrder}
                  />
                </div>
                <div class="bsos-row">
                  <div class="bsos-action-button" onclick={() => savePrompt(editedPrompt)}>Save</div>
                  <div class="bsos-action-button" onclick={() => { editedPrompt = null; }}>Cancel</div>
                  <div class="bsos-action-button" style="background-color: red;" onclick={() => defaultPrompt(editedPrompt)}>Reset</div>
                </div>
              </div>
            {/if}
          {/if}
        </div>

          <div class="bsos-row bsos-keep-size" style="overflow-y: hidden; align-items: center;">
            {#if !editedPrompt}
              {#if postContent}
                <div class="bsos-action-button" style="background-color: green;" onclick={copyToClipboard}>Post!</div> 
                <div class="bsos-action-button" onclick={clearGeneration}>Clear</div> 
              {/if}
              {#if hoveredPrompt}
                <div class="bsos-tooltip" style="padding-left: 4px">{hoveredPrompt.promptLabel}</div>
              {/if}
              {#if consumption?.cost}
                <div class="bsos-tooltip" style="padding-left: 4px">{Math.round(consumption.cost)} credits used</div>
              {/if}
            {/if}
          </div>
      </div>
    </div>
  </div>  
</div>  

<style>   
  .bsos-ui-container {     
    position: relative; /* Make this relative to the container */
    display: flex;     
    flex-direction: column;
    gap: 4px;     
    padding: 4px;     
    z-index: 2147483647;
    background-color: white;
    border-radius: 5px;     
    box-shadow: 0 2px 5px rgba(0,0,0,0.2);     
    max-width: inherit;
    min-height: inherit;
    max-height: inherit;
    height: inherit;
    overflow-y: hidden; /* Hide vertical scrollbar */
    word-wrap: break-word;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", sans-serif;
    font-size: 10px;
  }

  .bsos-actions {     
    position: sticky; /* This makes it float over the content */
    display: flex;
    flex-direction: col;
    height: inherit;
    max-width: calc(100% - 4px);
    gap: 4px;
    z-index: 10; /* Ensure it stays above content when scrolling */
  }

  .bsos-content {
    position: relative; /* Make this relative to the container */
    font-size: 14px;
    line-height: 1.5;
    color: darkslategray;
    height: 100%;
    width: 100%;
    overflow-y: auto; /* Enable vertical scrolling */
  }

  /* bsos-spinner-container */
  .bsos-spinner-container {     
    display: flex;
    justify-content: center;
    align-items: center; 
    width: 100%;
    overflow-y: hidden;
    height: 100%;
  }

  /* Spinner */
  .bsos-spinner {     
    display: inline-block;
    width: 1em;
    height: 1em;
    border: 2px solid rgba(0, 0, 0, 0.3);
    border-top-color: #4539A0;
    border-radius: 50%;
    will-change: transform;
    animation: 1s linear 0s infinite normal none running spin !important;
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  .bsos-action-button {
    background-color: #4539A0;   
    color: white;     
    border: none;     
    padding: 4px 4px;     
    border-radius: 5px;
    height: 16px;
    font-size: x-small;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap; /* Ensure the text inside divs does not wrap */
  }

  .bsos-prompt-button {
    background-color: lightgreen;     
    color: white;     
    border: none;
    padding: 4px 4px;     
    border-radius: 5px;
    height: 16px;
    font-size: x-small;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: space-between;
    white-space: nowrap; /* Ensure the text inside divs does not wrap */
    z-index: 10;
  }

  .bsos-prompt-button.selected {
    background-color: green; /* Change background color when selected */
    transition: background-color 0.3s; /* Smooth transition for bgc change */
  }

  .bsos-prompt-button:hover {
    background-color: green; /* Change background color when selected */
    transition: background-color 0.3s; /* Smooth transition for bgc change */
  }

  .bsos-tooltip {
    color: gray;
    font-style: italic;
  }

  .bsos-scrollable-wrapper {
    display: flex;
    flex-direction: row;
    flex: 1 1 auto;
    max-width: 100%; /* Restrict the width to the parent container */
    overflow-x: auto; /* Enable horizontal scrolling */
    overflow-y: hidden; /* Hide vertical scrollbar */
    gap: 4px; /* Add space between divs */
    white-space: nowrap; /* Prevent wrapping of the divs */
    padding-bottom: 2px; /* Add padding to the bottom to prevent horizontal scrollbar from overlapping the content */
    scrollbar-color: #4539A0 #0068FF ; /* Scrollbar color */
    scrollbar-width: thin;
  }

  .edit-form {
    width: 100%;
    justify-content: space-around;
    height: 100%;
  }

  .edit-form textarea {
      width: 100%;
      padding: 4px;
      font-size: x-small;
  }

  .edit-form input {
      width: 100%;
      padding: 4px;
      font-size: x-small;
  }

  /* Used dynamically in drag functions */
  :global(.bsos-scrollable-wrapper.active) {
    cursor: grabbing; /* Change cursor while dragging */
    user-select: none; /* Prevent text selection while dragging */
  }

  .bsos-scrollable-wrapper::-webkit-scrollbar {
    height: 6px; /* Custom scrollbar height */
  }

  .bsos-scrollable-wrapper::-webkit-scrollbar-thumb {
    background-color: #0068FF; /* Scrollbar color */
    border-radius: 10px;
  }

  .bsos-close-div {
    background-size: cover; /* Adjusts the size to cover the div */
    background-repeat: no-repeat; /* Ensures the image doesn’t repeat */
    background-position: center; /* Centers the image */
    color: #4539A0;
    width: 30px;
    height: 30px;
    border-radius: 5px;
    cursor: pointer;     
    display: inline-flex;
    align-content: center;
    justify-content: center;
    align-items: center;
  }

  .bsos-close-div-opacity {
    opacity: 1; /* Make divs semi-transparent */
    transition: opacity 0.3s; /* Smooth transition for opacity change */
    font-size: 0px;
  }

  .bsos-close-div-opacity:hover {
    opacity: 0.7; /* Fully opaque on hover */
    font-size: 16px;
    font-weight: 900;
  }

  .bsos-row {
    display: flex;
    gap: 4px;
    max-width: inherit;
    flex-wrap: nowrap;
    overflow-x: hidden; /* Hide horizontal overflow on the row */
  }
  
  .bsos-col {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex-wrap: nowrap;
    overflow-x: hidden; /* Hide horizontal overflow on the row */
  }

  .bsos-keep-size {
    flex: 0 0 auto;
  }

  .bsos-gear {
    width: 8px;
    height: 8px;
    filter: invert(1);
    padding-left: 4px;
    padding-right: 4px;
    z-index: 20;
  }

  .bsos-img {
    height: inherit;
    width: inherit;
    vertical-align: text-top;
    margin-bottom: unset;
  }
</style>
