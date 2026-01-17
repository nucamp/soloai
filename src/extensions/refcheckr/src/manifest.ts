import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
    name: 'RefCheckr: by BeSmartOnSocial.com',
    description: 'Verify claims and citations in real-time.',
    version: '1.0.0',
    manifest_version: 3,
    permissions: ['contextMenus', 'sidePanel', 'storage', 'cookies'],
    background: {
        service_worker: 'src/background/index.ts',
        type: 'module',
    },
    action: {
        default_title: 'RefCheckr',
        default_icon: {
            '16': 'icons/icon16.png',
            '32': 'icons/icon32.png',
            '48': 'icons/icon48.png',
            '128': 'icons/icon128.png',
        },
    },
    icons: {
        '16': 'icons/icon16.png',
        '32': 'icons/icon32.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
    },
    side_panel: {
        default_path: 'src/sidepanel/index.html',
    },
    content_scripts: [
        {
            matches: [
                '*://localhost/*',
                // '*://app.lupinlearn.com/*',
                'https://www.besmartonsocial.com/*'
            ],
            js: ['src/content/index.ts'],
        },
    ],
    host_permissions: [
        'http://localhost:3000/*',
        'https://www.besmartonsocial.com/*'
    ],
})
