import type { Plugin } from 'vite';
export function precacheList(fileNames: string[]): string[];
export function swSource(version: string, urls: string[], src?: string): string;
export function serviceWorker(): Plugin;
