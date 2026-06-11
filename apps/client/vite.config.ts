import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    // /mnt/c (WSL2 drvfs) emits no inotify events — poll or HMR never fires
    watch: { usePolling: true, interval: 300 },
  },
});
