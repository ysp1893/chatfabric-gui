import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Some websocket-related CommonJS dependencies expect a Node-style global in the browser.
const browserWindow = window as typeof window & { global?: Window };
browserWindow.global ??= window;

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
