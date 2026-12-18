// Lets phones install the portal to the home screen. Always loads fresh from the network.
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => self.clients.claim());
self.addEventListener('fetch', () => {});
