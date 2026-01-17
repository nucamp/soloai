import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { crx } from '@crxjs/vite-plugin'
import manifest from './src/manifest'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    suppressCrxHmrContextError(),
    svelte(),
    tailwindcss(),
    crx({ manifest }),
  ],
})

function suppressCrxHmrContextError(): Plugin {
  const crxClientPortId = '/@crx/client-port'
  const safeHmrPortCode = `
function isCrxHMRPayload(x) {
  return x.type === "custom" && x.event.startsWith("crx:");
}

class HMRPort {
  port;
  callbacks = new Map();

  constructor() {
    const pingIntervalMs = 5000;
    setInterval(() => {
      try {
        this.port?.postMessage({ data: "ping" });
      } catch (error) {
        if (error instanceof Error && error.message.includes("Extension context invalidated.")) {
          location.reload();
        } else {
          throw error;
        }
      }
    }, pingIntervalMs);
    setInterval(this.initPort, 5 * 60 * 1000);
    this.initPort();
  }

  initPort = () => {
    this.port?.disconnect();
    this.port = chrome.runtime.connect({ name: "@crx/client" });
    this.port.onDisconnect.addListener(this.handleDisconnect.bind(this));
    this.port.onMessage.addListener(this.handleMessage.bind(this));
    this.port.postMessage({ type: "connected" });
  };

  handleDisconnect = () => {
    if (this.callbacks.has("close")) {
      for (const cb of this.callbacks.get("close")) {
        cb({ wasClean: true });
      }
    }
  };

  handleMessage = (message) => {
    const forward = (data) => {
      if (this.callbacks.has("message")) {
        for (const cb of this.callbacks.get("message")) {
          cb({ data });
        }
      }
    };
    const payload = JSON.parse(message.data);
    if (isCrxHMRPayload(payload)) {
      if (payload.event === "crx:runtime-reload") {
        console.log("[crx] runtime reload");
        setTimeout(() => location.reload(), 500);
      } else {
        forward(JSON.stringify(payload.data));
      }
    } else {
      forward(message.data);
    }
  };

  addEventListener = (event, callback) => {
    const cbs = this.callbacks.get(event) ?? new Set();
    cbs.add(callback);
    this.callbacks.set(event, cbs);
  };

  send = (data) => {
    if (!this.port) {
      throw new Error("HMRPort is not initialized");
    }
    try {
      this.port.postMessage({ data });
    } catch (error) {
      if (error instanceof Error && error.message.includes("Extension context invalidated.")) {
        return;
      }
      throw error;
    }
  };
}

export { HMRPort };
`

  return {
    name: 'safe-crx-hmr-port',
    apply: 'serve',
    enforce: 'pre',
    resolveId(source) {
      if (source === crxClientPortId) {
        return crxClientPortId
      }
      return null
    },
    load(id) {
      if (id === crxClientPortId) {
        return safeHmrPortCode
      }
      return null
    },
  }
}
