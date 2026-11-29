import { registerRootComponent } from 'expo';
import { ExpoRoot } from 'expo-router';

export function NewsApp() {
  // Expo's workspace preset cannot resolve the nested Router package during export.
  const routes = require.context('./app', true, /\.[jt]sx?$/);
  return <ExpoRoot context={routes} />;
}

registerRootComponent(NewsApp);
