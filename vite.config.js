import {defineConfig} from 'vite';

export default defineConfig({
  // Keep the playable offline file and already-open sessions' lazy chunks available during a web rebuild.
  build:{emptyOutDir:false},
  server:{host:'127.0.0.1',port:4173,strictPort:true},
  preview:{host:'127.0.0.1',port:4175,strictPort:true}
});
