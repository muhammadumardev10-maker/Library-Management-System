import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const proxy = { '/api': process.env.API_URL || 'http://localhost:5000' };

export default defineConfig({ plugins: [react(), tailwindcss()], server: { port: 5173, proxy }, preview: { port: 4173, proxy } });
