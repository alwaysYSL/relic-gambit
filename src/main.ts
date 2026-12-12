import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-400-italic.css';
import './ui/styles.css';

import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { App } from './ui/app';

const app = new App(document.getElementById('app')!);

if (Capacitor.isNativePlatform()) {
  // Android back button: let the current screen handle it, otherwise leave the app.
  void NativeApp.addListener('backButton', () => {
    if (!app.back()) void NativeApp.minimizeApp();
  });
}
