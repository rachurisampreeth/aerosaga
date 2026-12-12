import {defineConfig} from 'vite';
export default defineConfig({define:{CESIUM_BASE_URL:JSON.stringify('/cesium/')},server:{port:5173,strictPort:true},build:{chunkSizeWarningLimit:2500}});
